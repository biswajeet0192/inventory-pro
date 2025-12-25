from fastapi import APIRouter, Depends, HTTPException
from typing import Optional
from bson import ObjectId
from datetime import datetime
from models import Supplier, PurchaseOrder, POStatus, UserRole
from main import suppliers_collection, purchase_orders_collection, skus_collection
from routers.auth import get_current_active_user, require_role
from routers.stock import update_stock_quantity

router = APIRouter()

def serialize_doc(doc):
    if doc and "_id" in doc:
        doc["id"] = str(doc["_id"])
        del doc["_id"]
    return doc

# Supplier endpoints
@router.post("/suppliers", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def create_supplier(supplier: Supplier, current_user: dict = Depends(get_current_active_user)):
    supplier_dict = supplier.dict()
    
    result = await suppliers_collection.insert_one(supplier_dict)
    supplier_dict["id"] = str(result.inserted_id)
    del supplier_dict["_id"]
    
    return supplier_dict

@router.get("/suppliers")
async def get_suppliers(
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if is_active is not None:
        query["is_active"] = is_active
    
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"contact_person": {"$regex": search, "$options": "i"}},
            {"phone": {"$regex": search, "$options": "i"}}
        ]
    
    suppliers = await suppliers_collection.find(query).to_list(length=1000)
    return [serialize_doc(s) for s in suppliers]

@router.get("/suppliers/{supplier_id}")
async def get_supplier(supplier_id: str, current_user: dict = Depends(get_current_active_user)):
    supplier = await suppliers_collection.find_one({"_id": ObjectId(supplier_id)})
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")
    
    return serialize_doc(supplier)

@router.put("/suppliers/{supplier_id}", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def update_supplier(
    supplier_id: str,
    supplier: Supplier,
    current_user: dict = Depends(get_current_active_user)
):
    supplier_dict = supplier.dict(exclude_unset=True)
    
    result = await suppliers_collection.update_one(
        {"_id": ObjectId(supplier_id)},
        {"$set": supplier_dict}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Supplier not found")
    
    return {"message": "Supplier updated successfully"}

# Purchase Order endpoints
@router.post("/purchase-orders", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def create_purchase_order(
    po: PurchaseOrder,
    current_user: dict = Depends(get_current_active_user)
):
    po_dict = po.dict()
    po_dict["created_by"] = str(current_user["_id"])
    
    # Verify supplier exists
    supplier = await suppliers_collection.find_one({"_id": ObjectId(po_dict["supplier_id"])})
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")
    
    # Verify all SKUs exist
    for item in po_dict["items"]:
        sku = await skus_collection.find_one({"_id": ObjectId(item["sku_id"])})
        if not sku:
            raise HTTPException(status_code=404, detail=f"SKU {item['sku_id']} not found")
    
    result = await purchase_orders_collection.insert_one(po_dict)
    po_dict["id"] = str(result.inserted_id)
    del po_dict["_id"]
    
    return po_dict

@router.get("/purchase-orders")
async def get_purchase_orders(
    supplier_id: Optional[str] = None,
    warehouse_id: Optional[str] = None,
    status: Optional[POStatus] = None,
    skip: int = 0,
    limit: int = 100,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if supplier_id:
        query["supplier_id"] = supplier_id
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    if status:
        query["status"] = status
    
    cursor = purchase_orders_collection.find(query).sort("created_at", -1).skip(skip).limit(limit)
    pos = await cursor.to_list(length=limit)
    
    # Enrich with supplier details
    enriched_pos = []
    for po in pos:
        po = serialize_doc(po)
        supplier = await suppliers_collection.find_one({"_id": ObjectId(po["supplier_id"])})
        if supplier:
            po["supplier_name"] = supplier["name"]
        enriched_pos.append(po)
    
    return enriched_pos

@router.get("/purchase-orders/{po_id}")
async def get_purchase_order(po_id: str, current_user: dict = Depends(get_current_active_user)):
    po = await purchase_orders_collection.find_one({"_id": ObjectId(po_id)})
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    
    return serialize_doc(po)

@router.put("/purchase-orders/{po_id}/approve", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def approve_purchase_order(po_id: str, current_user: dict = Depends(get_current_active_user)):
    result = await purchase_orders_collection.update_one(
        {"_id": ObjectId(po_id)},
        {
            "$set": {
                "status": POStatus.APPROVED,
                "approved_by": str(current_user["_id"]),
                "updated_at": datetime.utcnow()
            }
        }
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    
    return {"message": "Purchase order approved"}

@router.put("/purchase-orders/{po_id}/receive", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.STAFF]))])
async def receive_purchase_order(
    po_id: str,
    received_items: dict,  # {sku_id: quantity}
    current_user: dict = Depends(get_current_active_user)
):
    po = await purchase_orders_collection.find_one({"_id": ObjectId(po_id)})
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    
    if po["status"] != POStatus.APPROVED:
        raise HTTPException(status_code=400, detail="Purchase order must be approved first")
    
    # Update received quantities and stock
    for item in po["items"]:
        sku_id = item["sku_id"]
        if sku_id in received_items:
            received_qty = received_items[sku_id]
            
            # Update stock
            await update_stock_quantity(sku_id, received_qty)
            
            # Update PO item
            item["received_quantity"] += received_qty
    
    # Check if all items are fully received
    all_received = all(
        item["received_quantity"] >= item["quantity"]
        for item in po["items"]
    )
    
    new_status = POStatus.RECEIVED if all_received else POStatus.APPROVED
    
    result = await purchase_orders_collection.update_one(
        {"_id": ObjectId(po_id)},
        {
            "$set": {
                "items": po["items"],
                "status": new_status,
                "updated_at": datetime.utcnow()
            }
        }
    )
    
    return {"message": "Items received successfully", "status": new_status}
from fastapi import APIRouter, Depends, HTTPException
from typing import Optional
from bson import ObjectId
from datetime import datetime
from models import Sale, UserRole
from main import sales_collection, skus_collection, stock_movements_collection
from routers.auth import get_current_active_user, require_role
from routers.stock import update_stock_quantity

router = APIRouter()

def serialize_doc(doc):
    if doc and "_id" in doc:
        doc["id"] = str(doc["_id"])
        del doc["_id"]
    return doc

@router.post("/sales", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.STAFF]))])
async def create_sale(sale: Sale, current_user: dict = Depends(get_current_active_user)):
    sale_dict = sale.dict()
    sale_dict["performed_by"] = str(current_user["_id"])
    
    # Validate and update stock for each item
    for item in sale_dict["items"]:
        sku = await skus_collection.find_one({"_id": ObjectId(item["sku_id"])})
        if not sku:
            raise HTTPException(status_code=404, detail=f"SKU {item['sku_id']} not found")
        
        if sku["current_stock"] < item["quantity"]:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for SKU {sku['sku_code']}. Available: {sku['current_stock']}"
            )
        
        # Update stock
        await update_stock_quantity(item["sku_id"], -item["quantity"])
        
        # Create stock movement record
        movement = {
            "sku_id": item["sku_id"],
            "movement_type": "stock_out",
            "quantity": item["quantity"],
            "warehouse_id": sale_dict["warehouse_id"],
            "reference_id": sale_dict["sale_number"],
            "notes": f"Sale: {sale_dict['sale_number']}",
            "performed_by": str(current_user["_id"]),
            "created_at": datetime.utcnow()
        }
        await stock_movements_collection.insert_one(movement)
    
    # Create sale record
    result = await sales_collection.insert_one(sale_dict)
    sale_dict["id"] = str(result.inserted_id)
    del sale_dict["_id"]
    
    return sale_dict

@router.get("/sales")
async def get_sales(
    warehouse_id: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 100,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    if start_date or end_date:
        query["created_at"] = {}
        if start_date:
            query["created_at"]["$gte"] = start_date
        if end_date:
            query["created_at"]["$lte"] = end_date
    
    cursor = sales_collection.find(query).sort("created_at", -1).skip(skip).limit(limit)
    sales = await cursor.to_list(length=limit)
    
    return [serialize_doc(s) for s in sales]

@router.get("/sales/{sale_id}")
async def get_sale(sale_id: str, current_user: dict = Depends(get_current_active_user)):
    sale = await sales_collection.find_one({"_id": ObjectId(sale_id)})
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    
    return serialize_doc(sale)

@router.get("/sales-summary")
async def get_sales_summary(
    warehouse_id: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Get sales summary with total revenue and profit"""
    query = {}
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    if start_date or end_date:
        query["created_at"] = {}
        if start_date:
            query["created_at"]["$gte"] = start_date
        if end_date:
            query["created_at"]["$lte"] = end_date
    
    pipeline = [
        {"$match": query},
        {
            "$group": {
                "_id": None,
                "total_sales": {"$sum": 1},
                "total_revenue": {"$sum": "$total_amount"},
                "total_items_sold": {"$sum": {"$size": "$items"}}
            }
        }
    ]
    
    result = await sales_collection.aggregate(pipeline).to_list(length=1)
    
    if result:
        summary = result[0]
        del summary["_id"]
        return summary
    else:
        return {
            "total_sales": 0,
            "total_revenue": 0,
            "total_items_sold": 0
        }
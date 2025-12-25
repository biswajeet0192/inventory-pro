from fastapi import APIRouter, Depends, HTTPException
from typing import List, Optional
from bson import ObjectId
from datetime import datetime
from models import StockMovement, StockMovementType, UserRole
from main import stock_movements_collection, skus_collection, alerts_collection
from routers.auth import get_current_active_user, require_role

router = APIRouter()

def serialize_doc(doc):
    if doc and "_id" in doc:
        doc["id"] = str(doc["_id"])
        del doc["_id"]
    return doc

async def update_stock_quantity(sku_id: str, quantity_change: float):
    """Update SKU stock quantity and check for alerts"""
    sku = await skus_collection.find_one({"_id": ObjectId(sku_id)})
    if not sku:
        raise HTTPException(status_code=404, detail="SKU not found")
    
    new_stock = sku["current_stock"] + quantity_change
    
    if new_stock < 0:
        raise HTTPException(status_code=400, detail="Insufficient stock")
    
    # Update stock
    await skus_collection.update_one(
        {"_id": ObjectId(sku_id)},
        {"$set": {"current_stock": new_stock, "updated_at": datetime.utcnow()}}
    )
    
    # Check for low stock alert
    reorder_level = sku.get("reorder_level") or 10
    if new_stock < reorder_level:
        # Create alert if not already exists
        existing_alert = await alerts_collection.find_one({
            "sku_id": sku_id,
            "alert_type": "low_stock",
            "is_read": False
        })
        
        if not existing_alert:
            alert = {
                "alert_type": "low_stock",
                "sku_id": sku_id,
                "warehouse_id": sku["warehouse_id"],
                "message": f"Stock level for SKU {sku['sku_code']} is below reorder level. Current: {new_stock}, Reorder: {reorder_level}",
                "is_read": False,
                "created_at": datetime.utcnow()
            }
            await alerts_collection.insert_one(alert)
    
    return new_stock

@router.post("/movements", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.STAFF]))])
async def create_stock_movement(
    movement: StockMovement,
    current_user: dict = Depends(get_current_active_user)
):
    movement_dict = movement.dict()
    movement_dict["performed_by"] = str(current_user["_id"])
    
    # Validate warehouse access
    if current_user.get("warehouse_id") and current_user["warehouse_id"] != movement_dict["warehouse_id"]:
        raise HTTPException(status_code=403, detail="Access denied to this warehouse")
    
    # Calculate quantity change based on movement type
    quantity_change = 0
    if movement_dict["movement_type"] in [StockMovementType.STOCK_IN, StockMovementType.RETURN]:
        quantity_change = movement_dict["quantity"]
    elif movement_dict["movement_type"] in [StockMovementType.STOCK_OUT, StockMovementType.DAMAGE]:
        quantity_change = -movement_dict["quantity"]
    elif movement_dict["movement_type"] == StockMovementType.TRANSFER:
        if not movement_dict.get("destination_warehouse_id"):
            raise HTTPException(status_code=400, detail="Destination warehouse required for transfers")
        quantity_change = -movement_dict["quantity"]
    
    # Update stock
    new_stock = await update_stock_quantity(movement_dict["sku_id"], quantity_change)
    
    # If transfer, add stock to destination warehouse
    if movement_dict["movement_type"] == StockMovementType.TRANSFER:
        # Find or create SKU in destination warehouse
        dest_sku = await skus_collection.find_one({
            "product_id": movement_dict["sku_id"],
            "warehouse_id": movement_dict["destination_warehouse_id"]
        })
        
        if dest_sku:
            await update_stock_quantity(str(dest_sku["_id"]), movement_dict["quantity"])
    
    # Record movement
    result = await stock_movements_collection.insert_one(movement_dict)
    movement_dict["id"] = str(result.inserted_id)
    del movement_dict["_id"]
    movement_dict["new_stock_level"] = new_stock
    
    return movement_dict

@router.get("/movements")
async def get_stock_movements(
    sku_id: Optional[str] = None,
    warehouse_id: Optional[str] = None,
    movement_type: Optional[StockMovementType] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 100,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if sku_id:
        query["sku_id"] = sku_id
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    if movement_type:
        query["movement_type"] = movement_type
    
    if start_date or end_date:
        query["created_at"] = {}
        if start_date:
            query["created_at"]["$gte"] = start_date
        if end_date:
            query["created_at"]["$lte"] = end_date
    
    cursor = stock_movements_collection.find(query).sort("created_at", -1).skip(skip).limit(limit)
    movements = await cursor.to_list(length=limit)
    
    return [serialize_doc(m) for m in movements]

@router.get("/alerts")
async def get_alerts(
    warehouse_id: Optional[str] = None,
    is_read: Optional[bool] = None,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    if is_read is not None:
        query["is_read"] = is_read
    
    alerts = await alerts_collection.find(query).sort("created_at", -1).to_list(length=100)
    
    # Enrich with SKU details
    enriched_alerts = []
    for alert in alerts:
        alert = serialize_doc(alert)
        sku = await skus_collection.find_one({"_id": ObjectId(alert["sku_id"])})
        if sku:
            alert["sku_details"] = serialize_doc(sku)
        enriched_alerts.append(alert)
    
    return enriched_alerts

@router.put("/alerts/{alert_id}/read")
async def mark_alert_read(alert_id: str, current_user: dict = Depends(get_current_active_user)):
    result = await alerts_collection.update_one(
        {"_id": ObjectId(alert_id)},
        {"$set": {"is_read": True}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    return {"message": "Alert marked as read"}

@router.get("/inventory-summary")
async def get_inventory_summary(
    warehouse_id: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Get inventory value and summary statistics"""
    query = {}
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    # Aggregate inventory value
    pipeline = [
        {"$match": query},
        {
            "$group": {
                "_id": None,
                "total_items": {"$sum": 1},
                "total_stock": {"$sum": "$current_stock"},
                "total_value": {"$sum": {"$multiply": ["$current_stock", "$buying_price"]}},
                "low_stock_items": {
                    "$sum": {
                        "$cond": [
                            {"$lt": ["$current_stock", {"$ifNull": ["$reorder_level", 10]}]},
                            1,
                            0
                        ]
                    }
                }
            }
        }
    ]
    
    result = await skus_collection.aggregate(pipeline).to_list(length=1)
    
    if result:
        summary = result[0]
        del summary["_id"]
        return summary
    else:
        return {
            "total_items": 0,
            "total_stock": 0,
            "total_value": 0,
            "low_stock_items": 0
        }
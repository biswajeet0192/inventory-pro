from fastapi import APIRouter, Depends
from typing import Optional
from datetime import datetime, timedelta
from models import UserRole
from main import sales_collection, skus_collection, stock_movements_collection, products_collection
from routers.auth import get_current_active_user

router = APIRouter()

@router.get("/daily-sales")
async def get_daily_sales(
    days: int = 30,
    warehouse_id: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Get daily sales data for the last N days"""
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    
    query = {
        "created_at": {"$gte": start_date, "$lte": end_date}
    }
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    pipeline = [
        {"$match": query},
        {
            "$group": {
                "_id": {
                    "$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}
                },
                "total_sales": {"$sum": 1},
                "total_revenue": {"$sum": "$total_amount"}
            }
        },
        {"$sort": {"_id": 1}}
    ]
    
    result = await sales_collection.aggregate(pipeline).to_list(length=days)
    
    return [
        {
            "date": item["_id"],
            "total_sales": item["total_sales"],
            "total_revenue": item["total_revenue"]
        }
        for item in result
    ]

@router.get("/top-selling-products")
async def get_top_selling_products(
    limit: int = 10,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    warehouse_id: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Get top selling products by quantity sold"""
    query = {}
    
    if start_date or end_date:
        query["created_at"] = {}
        if start_date:
            query["created_at"]["$gte"] = start_date
        if end_date:
            query["created_at"]["$lte"] = end_date
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    pipeline = [
        {"$match": query},
        {"$unwind": "$items"},
        {
            "$group": {
                "_id": "$items.sku_id",
                "total_quantity": {"$sum": "$items.quantity"},
                "total_revenue": {"$sum": "$items.total"}
            }
        },
        {"$sort": {"total_quantity": -1}},
        {"$limit": limit}
    ]
    
    result = await sales_collection.aggregate(pipeline).to_list(length=limit)
    
    # Enrich with SKU details
    enriched_result = []
    for item in result:
        sku = await skus_collection.find_one({"_id": item["_id"]})
        if sku:
            product = await products_collection.find_one({"_id": sku["product_id"]})
            enriched_result.append({
                "sku_code": sku["sku_code"],
                "product_name": product["name"] if product else "Unknown",
                "total_quantity": item["total_quantity"],
                "total_revenue": item["total_revenue"]
            })
    
    return enriched_result

@router.get("/slow-moving-products")
async def get_slow_moving_products(
    days: int = 90,
    limit: int = 20,
    warehouse_id: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Get products with low sales velocity"""
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    
    query = {
        "created_at": {"$gte": start_date, "$lte": end_date}
    }
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    # Get all sold SKU IDs
    pipeline = [
        {"$match": query},
        {"$unwind": "$items"},
        {
            "$group": {
                "_id": "$items.sku_id",
                "total_sold": {"$sum": "$items.quantity"}
            }
        }
    ]
    
    sold_items = await sales_collection.aggregate(pipeline).to_list(length=1000)
    sold_sku_ids = {item["_id"] for item in sold_items}
    
    # Get SKUs with stock but not sold or low sales
    sku_query = {"current_stock": {"$gt": 0}}
    if warehouse_id:
        sku_query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        sku_query["warehouse_id"] = current_user["warehouse_id"]
    
    all_skus = await skus_collection.find(sku_query).to_list(length=1000)
    
    slow_moving = []
    for sku in all_skus:
        sku_id = str(sku["_id"])
        if sku_id not in sold_sku_ids:
            slow_moving.append({
                "sku_code": sku["sku_code"],
                "current_stock": sku["current_stock"],
                "total_sold": 0,
                "days_of_stock": days
            })
        else:
            sold_qty = next(
                (item["total_sold"] for item in sold_items if str(item["_id"]) == sku_id),
                0
            )
            if sold_qty < 5:  # Threshold for slow moving
                slow_moving.append({
                    "sku_code": sku["sku_code"],
                    "current_stock": sku["current_stock"],
                    "total_sold": sold_qty,
                    "days_of_stock": days
                })
    
    # Sort by lowest sales
    slow_moving.sort(key=lambda x: x["total_sold"])
    
    return slow_moving[:limit]

@router.get("/profit-margin-analysis")
async def get_profit_margin_analysis(
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    warehouse_id: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Calculate profit margins for sold products"""
    query = {}
    
    if start_date or end_date:
        query["created_at"] = {}
        if start_date:
            query["created_at"]["$gte"] = start_date
        if end_date:
            query["created_at"]["$lte"] = end_date
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    sales = await sales_collection.find(query).to_list(length=1000)
    
    total_revenue = 0
    total_cost = 0
    
    for sale in sales:
        for item in sale["items"]:
            sku = await skus_collection.find_one({"_id": item["sku_id"]})
            if sku:
                revenue = item["quantity"] * item["unit_price"]
                cost = item["quantity"] * sku["buying_price"]
                
                total_revenue += revenue
                total_cost += cost
    
    profit = total_revenue - total_cost
    margin = (profit / total_revenue * 100) if total_revenue > 0 else 0
    
    return {
        "total_revenue": total_revenue,
        "total_cost": total_cost,
        "total_profit": profit,
        "profit_margin_percentage": round(margin, 2)
    }

@router.get("/stock-value-by-category")
async def get_stock_value_by_category(
    warehouse_id: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    """Get total stock value grouped by product category"""
    query = {}
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    skus = await skus_collection.find(query).to_list(length=10000)
    
    category_values = {}
    
    for sku in skus:
        product = await products_collection.find_one({"_id": sku["product_id"]})
        if product:
            category = product.get("category", "Uncategorized")
            value = sku["current_stock"] * sku["buying_price"]
            
            if category in category_values:
                category_values[category] += value
            else:
                category_values[category] = value
    
    return [
        {"category": cat, "total_value": val}
        for cat, val in category_values.items()
    ]
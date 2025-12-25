from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from typing import List, Optional
from bson import ObjectId
from datetime import datetime
import uuid
from models import Product, SKU, UserRole
from main import products_collection, skus_collection
from routers.auth import get_current_active_user, require_role

router = APIRouter()

def serialize_doc(doc):
    if doc and "_id" in doc:
        doc["id"] = str(doc["_id"])
        del doc["_id"]
    return doc

@router.post("/products", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def create_product(product: Product, current_user: dict = Depends(get_current_active_user)):
    product_dict = product.dict()
    
    # Generate barcode if not provided
    if not product_dict.get("barcode"):
        product_dict["barcode"] = str(uuid.uuid4())[:12]
    
    # Check if barcode exists
    existing = await products_collection.find_one({"barcode": product_dict["barcode"]})
    if existing:
        raise HTTPException(status_code=400, detail="Barcode already exists")
    
    result = await products_collection.insert_one(product_dict)
    product_dict["id"] = str(result.inserted_id)
    del product_dict["_id"]
    
    return product_dict

@router.get("/products")
async def get_products(
    skip: int = 0,
    limit: int = 100,
    category: Optional[str] = None,
    search: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    if category:
        query["category"] = category
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"barcode": {"$regex": search, "$options": "i"}},
            {"brand": {"$regex": search, "$options": "i"}}
        ]
    
    cursor = products_collection.find(query).skip(skip).limit(limit)
    products = await cursor.to_list(length=limit)
    
    return [serialize_doc(p) for p in products]

@router.get("/products/{product_id}")
async def get_product(product_id: str, current_user: dict = Depends(get_current_active_user)):
    product = await products_collection.find_one({"_id": ObjectId(product_id)})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    # Get all SKUs for this product
    skus = await skus_collection.find({"product_id": product_id}).to_list(length=100)
    
    product = serialize_doc(product)
    product["skus"] = [serialize_doc(s) for s in skus]
    
    return product

@router.put("/products/{product_id}", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def update_product(
    product_id: str,
    product: Product,
    current_user: dict = Depends(get_current_active_user)
):
    product_dict = product.dict(exclude_unset=True)
    product_dict["updated_at"] = datetime.utcnow()
    
    result = await products_collection.update_one(
        {"_id": ObjectId(product_id)},
        {"$set": product_dict}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    return {"message": "Product updated successfully"}

@router.delete("/products/{product_id}", dependencies=[Depends(require_role([UserRole.ADMIN]))])
async def delete_product(product_id: str, current_user: dict = Depends(get_current_active_user)):
    # Check if product has SKUs
    sku_count = await skus_collection.count_documents({"product_id": product_id})
    if sku_count > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete product with existing SKUs. Delete SKUs first."
        )
    
    result = await products_collection.delete_one({"_id": ObjectId(product_id)})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    return {"message": "Product deleted successfully"}

# SKU Endpoints
@router.post("/skus", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def create_sku(sku: SKU, current_user: dict = Depends(get_current_active_user)):
    sku_dict = sku.dict()
    
    # Check if SKU code exists
    existing = await skus_collection.find_one({"sku_code": sku_dict["sku_code"]})
    if existing:
        raise HTTPException(status_code=400, detail="SKU code already exists")
    
    # Verify product exists
    product = await products_collection.find_one({"_id": ObjectId(sku_dict["product_id"])})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    result = await skus_collection.insert_one(sku_dict)
    sku_dict["id"] = str(result.inserted_id)
    del sku_dict["_id"]
    
    return sku_dict

@router.get("/skus")
async def get_skus(
    warehouse_id: Optional[str] = None,
    product_id: Optional[str] = None,
    low_stock: bool = False,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if warehouse_id:
        query["warehouse_id"] = warehouse_id
    elif current_user.get("warehouse_id"):
        query["warehouse_id"] = current_user["warehouse_id"]
    
    if product_id:
        query["product_id"] = product_id
    
    if low_stock:
        # Get SKUs where current_stock < reorder_level
        query["$expr"] = {"$lt": ["$current_stock", "$reorder_level"]}
    
    skus = await skus_collection.find(query).to_list(length=1000)
    return [serialize_doc(s) for s in skus]

@router.get("/skus/{sku_id}")
async def get_sku(sku_id: str, current_user: dict = Depends(get_current_active_user)):
    sku = await skus_collection.find_one({"_id": ObjectId(sku_id)})
    if not sku:
        raise HTTPException(status_code=404, detail="SKU not found")
    
    return serialize_doc(sku)

@router.put("/skus/{sku_id}", dependencies=[Depends(require_role([UserRole.ADMIN, UserRole.WAREHOUSE_MANAGER]))])
async def update_sku(
    sku_id: str,
    sku: SKU,
    current_user: dict = Depends(get_current_active_user)
):
    sku_dict = sku.dict(exclude_unset=True)
    sku_dict["updated_at"] = datetime.utcnow()
    
    result = await skus_collection.update_one(
        {"_id": ObjectId(sku_id)},
        {"$set": sku_dict}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="SKU not found")
    
    return {"message": "SKU updated successfully"}
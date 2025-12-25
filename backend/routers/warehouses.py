from fastapi import APIRouter, Depends, HTTPException
from bson import ObjectId
from models import Warehouse, UserRole
from main import warehouses_collection
from routers.auth import get_current_active_user, require_role

router = APIRouter()

def serialize_doc(doc):
    if doc and "_id" in doc:
        doc["id"] = str(doc["_id"])
        del doc["_id"]
    return doc

@router.post("/warehouses", dependencies=[Depends(require_role([UserRole.ADMIN]))])
async def create_warehouse(warehouse: Warehouse, current_user: dict = Depends(get_current_active_user)):
    warehouse_dict = warehouse.dict()
    
    result = await warehouses_collection.insert_one(warehouse_dict)
    warehouse_dict["id"] = str(result.inserted_id)
    del warehouse_dict["_id"]
    
    return warehouse_dict

@router.get("/warehouses")
async def get_warehouses(
    is_active: bool = None,
    current_user: dict = Depends(get_current_active_user)
):
    query = {}
    
    if is_active is not None:
        query["is_active"] = is_active
    
    warehouses = await warehouses_collection.find(query).to_list(length=100)
    return [serialize_doc(w) for w in warehouses]

@router.get("/warehouses/{warehouse_id}")
async def get_warehouse(warehouse_id: str, current_user: dict = Depends(get_current_active_user)):
    warehouse = await warehouses_collection.find_one({"_id": ObjectId(warehouse_id)})
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    
    return serialize_doc(warehouse)

@router.put("/warehouses/{warehouse_id}", dependencies=[Depends(require_role([UserRole.ADMIN]))])
async def update_warehouse(
    warehouse_id: str,
    warehouse: Warehouse,
    current_user: dict = Depends(get_current_active_user)
):
    warehouse_dict = warehouse.dict(exclude_unset=True)
    
    result = await warehouses_collection.update_one(
        {"_id": ObjectId(warehouse_id)},
        {"$set": warehouse_dict}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    
    return {"message": "Warehouse updated successfully"}

@router.delete("/warehouses/{warehouse_id}", dependencies=[Depends(require_role([UserRole.ADMIN]))])
async def delete_warehouse(warehouse_id: str, current_user: dict = Depends(get_current_active_user)):
    result = await warehouses_collection.update_one(
        {"_id": ObjectId(warehouse_id)},
        {"$set": {"is_active": False}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    
    return {"message": "Warehouse deactivated successfully"}
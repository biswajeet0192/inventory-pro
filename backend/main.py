from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from motor.motor_asyncio import AsyncIOMotorClient
from datetime import datetime, timedelta
from typing import Optional
import os
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Inventory Management System")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB connection
MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
client = AsyncIOMotorClient(MONGODB_URL)
db = client.inventory_db

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

# Database collections
users_collection = db.users
products_collection = db.products
skus_collection = db.skus
stock_movements_collection = db.stock_movements
suppliers_collection = db.suppliers
purchase_orders_collection = db.purchase_orders
sales_collection = db.sales
warehouses_collection = db.warehouses
alerts_collection = db.alerts

@app.on_event("startup")
async def startup_db_client():
    print("Connected to MongoDB")
    # Create indexes
    await users_collection.create_index("email", unique=True)
    await products_collection.create_index("barcode", unique=True, sparse=True)
    await skus_collection.create_index("sku_code", unique=True)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

@app.get("/")
async def root():
    return {"message": "Inventory Management System API", "version": "1.0"}

# Import routers (these will be defined in separate files)
from routers import auth, products, stock, suppliers, sales, analytics, warehouses

app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(products.router, prefix="/api/products", tags=["Products"])
app.include_router(stock.router, prefix="/api/stock", tags=["Stock Management"])
app.include_router(suppliers.router, prefix="/api/suppliers", tags=["Suppliers"])
app.include_router(sales.router, prefix="/api/sales", tags=["Sales"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])
app.include_router(warehouses.router, prefix="/api/warehouses", tags=["Warehouses"])
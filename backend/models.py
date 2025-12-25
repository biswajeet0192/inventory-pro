from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum

class UserRole(str, Enum):
    ADMIN = "admin"
    STAFF = "staff"
    WAREHOUSE_MANAGER = "warehouse_manager"
    READONLY = "readonly"

class User(BaseModel):
    email: EmailStr
    full_name: str
    role: UserRole
    is_active: bool = True
    warehouse_id: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    role: UserRole
    warehouse_id: Optional[str] = None

class Token(BaseModel):
    access_token: str
    token_type: str

class Product(BaseModel):
    name: str
    category: str
    description: Optional[str] = None
    brand: Optional[str] = None
    default_reorder_level: int = 10
    barcode: Optional[str] = None
    image_url: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class SKU(BaseModel):
    product_id: str
    sku_code: str
    unit_of_measurement: str  # pieces, kg, liters, etc.
    buying_price: float
    selling_price: float
    current_stock: float = 0
    warehouse_id: str
    supplier_id: Optional[str] = None
    reorder_level: Optional[int] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class StockMovementType(str, Enum):
    STOCK_IN = "stock_in"
    STOCK_OUT = "stock_out"
    TRANSFER = "transfer"
    ADJUSTMENT = "adjustment"
    DAMAGE = "damage"
    RETURN = "return"

class StockMovement(BaseModel):
    sku_id: str
    movement_type: StockMovementType
    quantity: float
    warehouse_id: str
    destination_warehouse_id: Optional[str] = None
    reference_id: Optional[str] = None  # PO or Sale ID
    notes: Optional[str] = None
    performed_by: str  # user_id
    created_at: datetime = Field(default_factory=datetime.utcnow)

class Supplier(BaseModel):
    name: str
    contact_person: str
    email: Optional[EmailStr] = None
    phone: str
    address: Optional[str] = None
    gstin: Optional[str] = None
    payment_terms: Optional[str] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

class POStatus(str, Enum):
    DRAFT = "draft"
    PENDING = "pending"
    APPROVED = "approved"
    RECEIVED = "received"
    CANCELLED = "cancelled"

class PurchaseOrderItem(BaseModel):
    sku_id: str
    quantity: float
    unit_price: float
    received_quantity: float = 0

class PurchaseOrder(BaseModel):
    po_number: str
    supplier_id: str
    warehouse_id: str
    items: List[PurchaseOrderItem]
    status: POStatus = POStatus.DRAFT
    total_amount: float
    expected_delivery_date: Optional[datetime] = None
    invoice_url: Optional[str] = None
    notes: Optional[str] = None
    created_by: str
    approved_by: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class SaleItem(BaseModel):
    sku_id: str
    quantity: float
    unit_price: float
    discount: float = 0
    total: float

class Sale(BaseModel):
    sale_number: str
    warehouse_id: str
    items: List[SaleItem]
    subtotal: float
    discount: float = 0
    tax: float = 0
    total_amount: float
    payment_method: str
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    performed_by: str
    created_at: datetime = Field(default_factory=datetime.utcnow)

class Warehouse(BaseModel):
    name: str
    location: str
    manager_id: Optional[str] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

class AlertType(str, Enum):
    LOW_STOCK = "low_stock"
    PREDICTED_STOCKOUT = "predicted_stockout"
    EXPIRY_WARNING = "expiry_warning"

class Alert(BaseModel):
    alert_type: AlertType
    sku_id: str
    warehouse_id: str
    message: str
    is_read: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
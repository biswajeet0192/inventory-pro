import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import {
  MagnifyingGlassIcon,
  XMarkIcon,
  ShoppingCartIcon,
  CameraIcon,
  PrinterIcon
} from '@heroicons/react/24/outline';
import jsQR from 'jsqr';

const POS = () => {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [showScanner, setShowScanner] = useState(false);
  const [processing, setProcessing] = useState(false);
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const scannerIntervalRef = useRef(null);

  useEffect(() => {
    fetchProducts();
  }, [search]);

  useEffect(() => {
    if (showScanner) {
      startScanner();
    } else {
      stopScanner();
    }
    return () => stopScanner();
  }, [showScanner]);

  const fetchProducts = async () => {
    try {
      const response = await axios.get('/products/skus', {
        params: { search }
      });
      setProducts(response.data);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    }
  };

  const startScanner = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        
        scannerIntervalRef.current = setInterval(() => {
          scanBarcode();
        }, 500);
      }
    } catch (error) {
      console.error('Failed to start camera:', error);
      alert('Camera access denied or not available');
      setShowScanner(false);
    }
  };

  const stopScanner = () => {
    if (scannerIntervalRef.current) {
      clearInterval(scannerIntervalRef.current);
    }
    
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(track => track.stop());
    }
  };

  const scanBarcode = () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const video = videoRef.current;
    
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.height = video.videoHeight;
      canvas.width = video.videoWidth;
      
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      
      if (code) {
        handleBarcodeScanned(code.data);
        setShowScanner(false);
      }
    }
  };

  const handleBarcodeScanned = async (barcode) => {
    try {
      const response = await axios.get('/products/products', {
        params: { search: barcode }
      });
      
      if (response.data.length > 0) {
        const product = response.data[0];
        if (product.skus && product.skus.length > 0) {
          addToCart(product.skus[0]);
        }
      } else {
        alert('Product not found');
      }
    } catch (error) {
      console.error('Failed to find product:', error);
    }
  };

  const addToCart = (sku) => {
    const existingItem = cart.find(item => item.sku_id === sku.id);
    
    if (existingItem) {
      if (existingItem.quantity >= sku.current_stock) {
        alert('Insufficient stock');
        return;
      }
      setCart(cart.map(item =>
        item.sku_id === sku.id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      if (sku.current_stock < 1) {
        alert('Out of stock');
        return;
      }
      setCart([...cart, {
        sku_id: sku.id,
        sku_code: sku.sku_code,
        quantity: 1,
        unit_price: sku.selling_price,
        discount: 0
      }]);
    }
  };

  const updateCartItem = (skuId, field, value) => {
    setCart(cart.map(item =>
      item.sku_id === skuId ? { ...item, [field]: value } : item
    ));
  };

  const removeFromCart = (skuId) => {
    setCart(cart.filter(item => item.sku_id !== skuId));
  };

  const calculateTotal = () => {
    const subtotal = cart.reduce((sum, item) => {
      return sum + (item.quantity * item.unit_price - item.discount);
    }, 0);
    
    const discountAmount = subtotal * (discount / 100);
    const tax = (subtotal - discountAmount) * 0.1; // 10% tax
    const total = subtotal - discountAmount + tax;
    
    return { subtotal, discountAmount, tax, total };
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert('Cart is empty');
      return;
    }

    setProcessing(true);
    
    try {
      const { subtotal, tax, total } = calculateTotal();
      
      const saleData = {
        sale_number: `SALE-${Date.now()}`,
        warehouse_id: 'default', // Should come from user context
        items: cart.map(item => ({
          sku_id: item.sku_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount: item.discount,
          total: item.quantity * item.unit_price - item.discount
        })),
        subtotal,
        discount: discount,
        tax,
        total_amount: total,
        payment_method: paymentMethod,
        customer_name: customerName || null,
        customer_phone: customerPhone || null,
        performed_by: 'current_user_id'
      };

      await axios.post('/sales/sales', saleData);
      
      alert('Sale completed successfully!');
      
      // Reset form
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscount(0);
      setPaymentMethod('cash');
      
    } catch (error) {
      console.error('Failed to complete sale:', error);
      alert('Failed to complete sale: ' + (error.response?.data?.detail || error.message));
    } finally {
      setProcessing(false);
    }
  };

  const { subtotal, discountAmount, tax, total } = calculateTotal();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900">Point of Sale</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Product Search & List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search products by name, SKU, or barcode..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <button
                onClick={() => setShowScanner(!showScanner)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <CameraIcon className="h-5 w-5" />
              </button>
            </div>
          </div>

          {showScanner && (
            <div className="bg-white rounded-lg shadow p-4">
              <video ref={videoRef} className="w-full rounded-lg" />
              <canvas ref={canvasRef} className="hidden" />
              <button
                onClick={() => setShowScanner(false)}
                className="mt-2 w-full px-4 py-2 bg-red-600 text-white rounded-lg"
              >
                Close Scanner
              </button>
            </div>
          )}

          <div className="bg-white rounded-lg shadow">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4">
              {products.map((sku) => (
                <div
                  key={sku.id}
                  onClick={() => addToCart(sku)}
                  className="p-4 border rounded-lg hover:border-blue-500 cursor-pointer transition-colors"
                >
                  <h3 className="font-medium text-gray-900 truncate">
                    {sku.sku_code}
                  </h3>
                  <p className="text-sm text-gray-500">
                    Stock: {sku.current_stock}
                  </p>
                  <p className="text-lg font-bold text-blue-600 mt-2">
                    ${sku.selling_price.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="space-y-4">
          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="text-lg font-semibold mb-4 flex items-center">
              <ShoppingCartIcon className="h-5 w-5 mr-2" />
              Cart ({cart.length})
            </h2>

            <div className="space-y-2 max-h-64 overflow-y-auto mb-4">
              {cart.map((item) => (
                <div key={item.sku_id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <div className="flex-1">
                    <p className="font-medium text-sm">{item.sku_code}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateCartItem(item.sku_id, 'quantity', parseInt(e.target.value))}
                        className="w-16 px-2 py-1 border rounded text-sm"
                      />
                      <span className="text-sm text-gray-600">
                        × ${item.unit_price.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">
                      ${(item.quantity * item.unit_price).toFixed(2)}
                    </p>
                    <button
                      onClick={() => removeFromCart(item.sku_id)}
                      className="text-red-600 hover:text-red-800 text-sm mt-1"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t pt-4">
              <input
                type="text"
                placeholder="Customer Name (Optional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
              <input
                type="tel"
                placeholder="Customer Phone (Optional)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
              
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-600">Discount %:</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={discount}
                  onChange={(e) => setDiscount(parseFloat(e.target.value))}
                  className="flex-1 px-3 py-2 border rounded-lg text-sm"
                />
              </div>

              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              >
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="upi">UPI</option>
              </select>
            </div>

            <div className="space-y-1 border-t pt-4 mt-4">
              <div className="flex justify-between text-sm">
                <span>Subtotal:</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm text-red-600">
                <span>Discount:</span>
                <span>-${discountAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Tax (10%):</span>
                <span>${tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-lg border-t pt-2">
                <span>Total:</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing}
              className="w-full mt-4 px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 font-semibold"
            >
              {processing ? 'Processing...' : 'Complete Sale'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default POS;
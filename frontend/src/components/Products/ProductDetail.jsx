import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeftIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  PhotoIcon
} from '@heroicons/react/24/outline';

const ProductDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showSKUModal, setShowSKUModal] = useState(false);
  const [editingSKU, setEditingSKU] = useState(null);
  const [skuFormData, setSKUFormData] = useState({
    sku_code: '',
    unit_of_measurement: 'pieces',
    buying_price: 0,
    selling_price: 0,
    current_stock: 0,
    warehouse_id: 'default',
    reorder_level: 10
  });

  useEffect(() => {
    fetchProduct();
  }, [id]);

  const fetchProduct = async () => {
    try {
      const response = await axios.get(`/products/products/${id}`);
      setProduct(response.data);
    } catch (error) {
      console.error('Failed to fetch product:', error);
      alert('Product not found');
      navigate('/products');
    } finally {
      setLoading(false);
    }
  };

  const handleSKUSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = {
        ...skuFormData,
        product_id: id,
        buying_price: parseFloat(skuFormData.buying_price),
        selling_price: parseFloat(skuFormData.selling_price),
        current_stock: parseFloat(skuFormData.current_stock),
        reorder_level: parseInt(skuFormData.reorder_level)
      };

      if (editingSKU) {
        await axios.put(`/products/skus/${editingSKU.id}`, data);
      } else {
        await axios.post('/products/skus', data);
      }
      
      setShowSKUModal(false);
      setEditingSKU(null);
      resetSKUForm();
      fetchProduct();
    } catch (error) {
      console.error('Failed to save SKU:', error);
      alert('Failed to save SKU: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handleEditSKU = (sku) => {
    setEditingSKU(sku);
    setSKUFormData({
      sku_code: sku.sku_code,
      unit_of_measurement: sku.unit_of_measurement,
      buying_price: sku.buying_price,
      selling_price: sku.selling_price,
      current_stock: sku.current_stock,
      warehouse_id: sku.warehouse_id,
      reorder_level: sku.reorder_level || 10
    });
    setShowSKUModal(true);
  };

  const resetSKUForm = () => {
    setSKUFormData({
      sku_code: '',
      unit_of_measurement: 'pieces',
      buying_price: 0,
      selling_price: 0,
      current_stock: 0,
      warehouse_id: 'default',
      reorder_level: 10
    });
  };

  const handleSKUChange = (e) => {
    setSKUFormData({
      ...skuFormData,
      [e.target.name]: e.target.value
    });
  };

  const calculateMargin = (buying, selling) => {
    if (buying === 0) return 0;
    return ((selling - buying) / buying * 100).toFixed(2);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!product) {
    return <div>Product not found</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/products')}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <ArrowLeftIcon className="h-5 w-5" />
          </button>
          <h1 className="text-3xl font-bold text-gray-900">{product.name}</h1>
        </div>
        <button
          onClick={() => {
            resetSKUForm();
            setEditingSKU(null);
            setShowSKUModal(true);
          }}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Add SKU
        </button>
      </div>

      {/* Product Info */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1">
            <div className="h-64 bg-gray-200 rounded-lg flex items-center justify-center">
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-full w-full object-cover rounded-lg"
                />
              ) : (
                <PhotoIcon className="h-24 w-24 text-gray-400" />
              )}
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-medium text-gray-500">Category</h3>
                <p className="text-lg text-gray-900">{product.category}</p>
              </div>
              {product.brand && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Brand</h3>
                  <p className="text-lg text-gray-900">{product.brand}</p>
                </div>
              )}
              {product.description && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Description</h3>
                  <p className="text-gray-900">{product.description}</p>
                </div>
              )}
              <div>
                <h3 className="text-sm font-medium text-gray-500">Barcode</h3>
                <p className="text-lg text-gray-900 font-mono">{product.barcode}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Default Reorder Level</h3>
                <p className="text-lg text-gray-900">{product.default_reorder_level} units</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SKUs Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900">Stock Keeping Units (SKUs)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  SKU Code
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Unit
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Buying Price
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Selling Price
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Margin
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Stock
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {product.skus?.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-12 text-center text-gray-500">
                    No SKUs created yet. Click "Add SKU" to get started.
                  </td>
                </tr>
              ) : (
                product.skus?.map((sku) => (
                  <tr key={sku.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="font-medium text-gray-900">{sku.sku_code}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {sku.unit_of_measurement}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      ${sku.buying_price.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      ${sku.selling_price.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-sm font-medium ${
                        calculateMargin(sku.buying_price, sku.selling_price) > 0
                          ? 'text-green-600'
                          : 'text-red-600'
                      }`}>
                        {calculateMargin(sku.buying_price, sku.selling_price)}%
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        sku.current_stock < (sku.reorder_level || 10)
                          ? 'bg-red-100 text-red-800'
                          : 'bg-green-100 text-green-800'
                      }`}>
                        {sku.current_stock}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEditSKU(sku)}
                          className="text-blue-600 hover:text-blue-800"
                        >
                          <PencilIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SKU Modal */}
      {showSKUModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full">
            <div className="p-6 border-b">
              <h2 className="text-2xl font-bold text-gray-900">
                {editingSKU ? 'Edit SKU' : 'Add New SKU'}
              </h2>
            </div>
            <form onSubmit={handleSKUSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    SKU Code *
                  </label>
                  <input
                    type="text"
                    name="sku_code"
                    required
                    value={skuFormData.sku_code}
                    onChange={handleSKUChange}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., PROD-001-RED-M"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Unit of Measurement *
                  </label>
                  <select
                    name="unit_of_measurement"
                    value={skuFormData.unit_of_measurement}
                    onChange={handleSKUChange}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="pieces">Pieces</option>
                    <option value="kg">Kilograms</option>
                    <option value="liters">Liters</option>
                    <option value="meters">Meters</option>
                    <option value="boxes">Boxes</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Buying Price *
                  </label>
                  <input
                    type="number"
                    name="buying_price"
                    required
                    step="0.01"
                    min="0"
                    value={skuFormData.buying_price}
                    onChange={handleSKUChange}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    name="selling_price"
                    required
                    step="0.01"
                    min="0"
                    value={skuFormData.selling_price}
                    onChange={handleSKUChange}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Current Stock
                  </label>
                  <input
                    type="number"
                    name="current_stock"
                    step="0.01"
                    min="0"
                    value={skuFormData.current_stock}
                    onChange={handleSKUChange}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Reorder Level
                  </label>
                  <input
                    type="number"
                    name="reorder_level"
                    min="0"
                    value={skuFormData.reorder_level}
                    onChange={handleSKUChange}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowSKUModal(false);
                    setEditingSKU(null);
                    resetSKUForm();
                  }}
                  className="px-4 py-2 border rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  {editingSKU ? 'Update' : 'Create'} SKU
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetail;
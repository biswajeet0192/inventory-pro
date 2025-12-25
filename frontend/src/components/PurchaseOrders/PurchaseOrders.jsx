import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  PlusIcon,
  CheckCircleIcon,
  XMarkIcon,
  DocumentTextIcon
} from '@heroicons/react/24/outline';

const PurchaseOrders = () => {
  const [pos, setPOs] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [skus, setSKUs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [selectedPO, setSelectedPO] = useState(null);
  const [items, setItems] = useState([{ sku_id: '', quantity: 0, unit_price: 0 }]);
  const [formData, setFormData] = useState({
    supplier_id: '',
    warehouse_id: 'default',
    expected_delivery_date: '',
    notes: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [posRes, suppliersRes, skusRes] = await Promise.all([
        axios.get('/suppliers/purchase-orders'),
        axios.get('/suppliers/suppliers'),
        axios.get('/products/skus')
      ]);
      setPOs(posRes.data);
      setSuppliers(suppliersRes.data);
      setSKUs(skusRes.data);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const totalAmount = items.reduce((sum, item) => 
        sum + (parseFloat(item.quantity) * parseFloat(item.unit_price)), 0
      );

      const poData = {
        po_number: `PO-${Date.now()}`,
        supplier_id: formData.supplier_id,
        warehouse_id: formData.warehouse_id,
        items: items.map(item => ({
          sku_id: item.sku_id,
          quantity: parseFloat(item.quantity),
          unit_price: parseFloat(item.unit_price),
          received_quantity: 0
        })),
        status: 'draft',
        total_amount: totalAmount,
        expected_delivery_date: formData.expected_delivery_date || null,
        notes: formData.notes,
        created_by: 'current_user_id'
      };

      await axios.post('/suppliers/purchase-orders', poData);
      setShowModal(false);
      resetForm();
      fetchData();
    } catch (error) {
      console.error('Failed to create PO:', error);
      alert('Failed to create PO: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handleApprove = async (poId) => {
    if (!window.confirm('Approve this purchase order?')) return;
    try {
      await axios.put(`/suppliers/purchase-orders/${poId}/approve`);
      fetchData();
    } catch (error) {
      console.error('Failed to approve PO:', error);
      alert('Failed to approve PO');
    }
  };

  const handleReceive = async (po) => {
    setSelectedPO(po);
  };

  const confirmReceive = async () => {
    if (!selectedPO) return;
    
    const receivedItems = {};
    selectedPO.items.forEach(item => {
      const qty = document.getElementById(`receive-qty-${item.sku_id}`)?.value;
      if (qty && parseFloat(qty) > 0) {
        receivedItems[item.sku_id] = parseFloat(qty);
      }
    });

    try {
      await axios.put(`/suppliers/purchase-orders/${selectedPO.id}/receive`, receivedItems);
      setSelectedPO(null);
      fetchData();
    } catch (error) {
      console.error('Failed to receive items:', error);
      alert('Failed to receive items');
    }
  };

  const addItem = () => {
    setItems([...items, { sku_id: '', quantity: 0, unit_price: 0 }]);
  };

  const removeItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index, field, value) => {
    const newItems = [...items];
    newItems[index][field] = value;
    setItems(newItems);
  };

  const resetForm = () => {
    setFormData({
      supplier_id: '',
      warehouse_id: 'default',
      expected_delivery_date: '',
      notes: ''
    });
    setItems([{ sku_id: '', quantity: 0, unit_price: 0 }]);
  };

  const getStatusColor = (status) => {
    const colors = {
      draft: 'bg-gray-100 text-gray-800',
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-blue-100 text-blue-800',
      received: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Purchase Orders</h1>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Create PO
        </button>
      </div>

      {/* POs Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  PO Number
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Supplier
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Total Amount
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Created
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {pos.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                    No purchase orders found
                  </td>
                </tr>
              ) : (
                pos.map((po) => (
                  <tr key={po.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="font-medium text-gray-900">{po.po_number}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {po.supplier_name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      ${po.total_amount.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(po.status)}`}>
                        {po.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(po.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="flex gap-2">
                        {po.status === 'draft' && (
                          <button
                            onClick={() => handleApprove(po.id)}
                            className="text-green-600 hover:text-green-800"
                            title="Approve"
                          >
                            <CheckCircleIcon className="h-5 w-5" />
                          </button>
                        )}
                        {po.status === 'approved' && (
                          <button
                            onClick={() => handleReceive(po)}
                            className="text-blue-600 hover:text-blue-800"
                            title="Receive Items"
                          >
                            <DocumentTextIcon className="h-5 w-5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create PO Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b">
              <h2 className="text-2xl font-bold text-gray-900">Create Purchase Order</h2>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Supplier *
                  </label>
                  <select
                    required
                    value={formData.supplier_id}
                    onChange={(e) => setFormData({...formData, supplier_id: e.target.value})}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select Supplier</option>
                    {suppliers.filter(s => s.is_active).map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Expected Delivery
                  </label>
                  <input
                    type="date"
                    value={formData.expected_delivery_date}
                    onChange={(e) => setFormData({...formData, expected_delivery_date: e.target.value})}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Items</label>
                  <button
                    type="button"
                    onClick={addItem}
                    className="text-sm text-blue-600 hover:text-blue-800"
                  >
                    + Add Item
                  </button>
                </div>
                <div className="space-y-2">
                  {items.map((item, index) => (
                    <div key={index} className="flex gap-2 items-start">
                      <select
                        required
                        value={item.sku_id}
                        onChange={(e) => updateItem(index, 'sku_id', e.target.value)}
                        className="flex-1 px-3 py-2 border rounded-lg"
                      >
                        <option value="">Select SKU</option>
                        {skus.map((sku) => (
                          <option key={sku.id} value={sku.id}>
                            {sku.sku_code}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        required
                        step="0.01"
                        min="0"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                        className="w-24 px-3 py-2 border rounded-lg"
                      />
                      <input
                        type="number"
                        required
                        step="0.01"
                        min="0"
                        placeholder="Price"
                        value={item.unit_price}
                        onChange={(e) => updateItem(index, 'unit_price', e.target.value)}
                        className="w-28 px-3 py-2 border rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="p-2 text-red-600 hover:text-red-800"
                      >
                        <XMarkIcon className="h-5 w-5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  rows="3"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 border rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create Purchase Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive Items Modal */}
      {selectedPO && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full">
            <div className="p-6 border-b">
              <h2 className="text-2xl font-bold text-gray-900">
                Receive Items - {selectedPO.po_number}
              </h2>
            </div>
            <div className="p-6 space-y-4">
              {selectedPO.items.map((item, index) => (
                <div key={index} className="flex items-center gap-4">
                  <div className="flex-1">
                    <p className="font-medium">{item.sku_id}</p>
                    <p className="text-sm text-gray-500">
                      Ordered: {item.quantity} | Received: {item.received_quantity}
                    </p>
                  </div>
                  <input
                    type="number"
                    id={`receive-qty-${item.sku_id}`}
                    step="0.01"
                    min="0"
                    max={item.quantity - item.received_quantity}
                    defaultValue={item.quantity - item.received_quantity}
                    className="w-24 px-3 py-2 border rounded-lg"
                    placeholder="Qty"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  onClick={() => setSelectedPO(null)}
                  className="px-4 py-2 border rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmReceive}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  Confirm Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PurchaseOrders;
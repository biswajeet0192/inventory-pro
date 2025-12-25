import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import {
  CubeIcon,
  ShoppingCartIcon,
  CurrencyDollarIcon,
  ExclamationTriangleIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon
} from '@heroicons/react/24/outline';

const Dashboard = () => {
  const [summary, setSummary] = useState(null);
  const [recentSales, setRecentSales] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [summaryRes, salesRes, lowStockRes] = await Promise.all([
        axios.get('/stock/inventory-summary'),
        axios.get('/sales/sales', { params: { limit: 5 } }),
        axios.get('/products/skus', { params: { low_stock: true } })
      ]);

      setSummary(summaryRes.data);
      setRecentSales(salesRes.data);
      setLowStockItems(lowStockRes.data);
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const stats = [
    {
      name: 'Total Items',
      value: summary?.total_items || 0,
      icon: CubeIcon,
      color: 'bg-blue-500'
    },
    {
      name: 'Total Stock Units',
      value: summary?.total_stock?.toFixed(0) || 0,
      icon: ShoppingCartIcon,
      color: 'bg-green-500'
    },
    {
      name: 'Inventory Value',
      value: `$${summary?.total_value?.toFixed(2) || 0}`,
      icon: CurrencyDollarIcon,
      color: 'bg-purple-500'
    },
    {
      name: 'Low Stock Alerts',
      value: summary?.low_stock_items || 0,
      icon: ExclamationTriangleIcon,
      color: 'bg-red-500'
    }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div key={stat.name} className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">{stat.name}</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {stat.value}
                </p>
              </div>
              <div className={`${stat.color} p-3 rounded-lg`}>
                <stat.icon className="h-6 w-6 text-white" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Sales */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Recent Sales</h2>
              <Link
                to="/sales"
                className="text-sm text-blue-600 hover:text-blue-800"
              >
                View All
              </Link>
            </div>
          </div>
          <div className="p-6">
            {recentSales.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No recent sales</p>
            ) : (
              <div className="space-y-4">
                {recentSales.map((sale) => (
                  <div
                    key={sale.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <p className="font-medium text-gray-900">
                        {sale.sale_number}
                      </p>
                      <p className="text-sm text-gray-500">
                        {new Date(sale.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">
                        ${sale.total_amount.toFixed(2)}
                      </p>
                      <p className="text-sm text-gray-500">
                        {sale.items.length} items
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Items */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                Low Stock Items
              </h2>
              <Link
                to="/inventory"
                className="text-sm text-blue-600 hover:text-blue-800"
              >
                View All
              </Link>
            </div>
          </div>
          <div className="p-6">
            {lowStockItems.length === 0 ? (
              <p className="text-gray-500 text-center py-4">
                All items are well stocked
              </p>
            ) : (
              <div className="space-y-4">
                {lowStockItems.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-4 bg-red-50 rounded-lg"
                  >
                    <div>
                      <p className="font-medium text-gray-900">
                        {item.sku_code}
                      </p>
                      <p className="text-sm text-gray-500">
                        Current: {item.current_stock} | 
                        Reorder: {item.reorder_level || 10}
                      </p>
                    </div>
                    <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            to="/pos"
            className="flex items-center justify-center px-6 py-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <ShoppingCartIcon className="h-5 w-5 mr-2" />
            New Sale
          </Link>
          <Link
            to="/products"
            className="flex items-center justify-center px-6 py-4 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            <CubeIcon className="h-5 w-5 mr-2" />
            Add Product
          </Link>
          <Link
            to="/purchase-orders"
            className="flex items-center justify-center px-6 py-4 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
          >
            <ArrowTrendingUpIcon className="h-5 w-5 mr-2" />
            Create PO
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
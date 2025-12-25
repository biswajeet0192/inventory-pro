import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './components/Auth/Login';
import Register from './components/Auth/Register';
import Dashboard from './components/Dashboard/Dashboard';
import Products from './components/Products/Products';
import ProductDetail from './components/Products/ProductDetail';
import Inventory from './components/Inventory/Inventory';
import Sales from './components/Sales/Sales';
import POS from './components/Sales/POS';
import Suppliers from './components/Suppliers/Suppliers';
import PurchaseOrders from './components/PurchaseOrders/PurchaseOrders';
import Analytics from './components/Analytics/Analytics';
import Warehouses from './components/Warehouses/Warehouses';
import Layout from './components/Layout/Layout';

const PrivateRoute = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }
  
  return user ? children : <Navigate to="/login" />;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          <Route path="/" element={
            <PrivateRoute>
              <Layout />
            </PrivateRoute>
          }>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="products/:id" element={<ProductDetail />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="sales" element={<Sales />} />
            <Route path="pos" element={<POS />} />
            <Route path="suppliers" element={<Suppliers />} />
            <Route path="purchase-orders" element={<PurchaseOrders />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="warehouses" element={<Warehouses />} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
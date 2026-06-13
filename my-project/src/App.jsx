import React from 'react';
import Dashboard from './Dashboard';
import './App.css'; // Optional, but index.css carries tailwind config

function App() {
  return (
    <div className="bg-black min-h-screen text-white">
      <Dashboard />
    </div>
  );
}

export default App;

import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { CanvasProvider } from './context/CanvasContext'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <CanvasProvider>
        <App />
      </CanvasProvider>
    </AuthProvider>
  </React.StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './views/styles/index.css'
import './views/styles/theme-mission.css'
import './views/styles/suivi.css'
import App from './views/App.jsx'
// Finitions mobiles : chargées après les styles des composants (App.jsx importe mobile-navigation.css)
import './views/styles/mobile-polish.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

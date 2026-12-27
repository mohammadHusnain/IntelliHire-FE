import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans/opsz.css'
import './styles/fonts.css'
import './index.css'
import './styles/portal.css'
import App from './App.jsx'
import { preloadPath } from './config/pages'

// The screen in the address bar is fetched at once, not after the app has started and looked up its route.
preloadPath(window.location.pathname)

createRoot(document.getElementById('root')).render(<App />)

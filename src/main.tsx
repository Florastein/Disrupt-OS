import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/tokens.css'
import './styles/glass.css'
import './styles/shell.css'
import './styles/apps.css'
import './styles/refinements.css'
import './system/shell'

const container = document.getElementById('root')
if (!container) throw new Error('Missing #root')

createRoot(container).render(<App />)

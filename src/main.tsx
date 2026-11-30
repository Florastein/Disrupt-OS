import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/tokens.css'
import './styles/glass.css'
import './styles/shell.css'
import './styles/apps-base.css'
import './styles/files.css'
import './styles/editor.css'
import './styles/terminal.css'
import './styles/notes.css'
import './styles/chat.css'
import './styles/calculator.css'
import './styles/gallery.css'
import './styles/preview.css'
import './styles/settings.css'
import './styles/welcome-about.css'
import './styles/refinements.css'
import './system/shell'

const container = document.getElementById('root')
if (!container) throw new Error('Missing #root')

createRoot(container).render(<App />)

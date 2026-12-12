import { createRoot } from 'react-dom/client'
import { App } from './app'

const container = document.getElementById('root')

if (!container) {
  throw new Error('index.html must contain an empty #root element')
}

createRoot(container).render(<App />)

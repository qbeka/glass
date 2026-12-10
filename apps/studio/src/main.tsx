import { createRoot } from 'react-dom/client';
import './shared/tokens.css';
import './studio/studio.css';
import { App } from './studio/App';

createRoot(document.getElementById('root')!).render(<App />);

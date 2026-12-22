import {createRoot} from 'react-dom/client';
import {auditConsoleCapture} from './audit/consoleHook';
import App from './App.tsx';
import './index.css';

auditConsoleCapture.install();

createRoot(document.getElementById('root')!).render(<App />);

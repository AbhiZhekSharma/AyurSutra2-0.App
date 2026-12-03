import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import './premium.css';
import RenderBoundary from './components/RenderBoundary';

createRoot(document.getElementById("root")!).render(<RenderBoundary><App /></RenderBoundary>);

import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { start } from './ui/app';

start();
registerSW({ immediate: true });

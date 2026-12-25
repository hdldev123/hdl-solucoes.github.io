// Primeiro import do main.tsx: liga o monitoramento antes de o resto do site carregar.
import { iniciarMonitoramento } from './navegador.js';

iniciarMonitoramento(__MONITORAMENTO__);

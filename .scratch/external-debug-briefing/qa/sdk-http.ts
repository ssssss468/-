// Only the platform transport boundary is replaced. All calls use real loopback HTTP.
import axios from 'axios';
export const axiosForBackend = axios.create();

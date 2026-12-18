import axios from 'axios';
export const axiosForBackend=axios.create();
export const resolveAppUrl=(value:string)=>value;
export const UniversalLink=({to,children}:any)=><a href={to}>{children}</a>;
export const display=(value:unknown)=>value==null?'—':Array.isArray(value)?value.join('、'):String(value);
export const logger={error(){},warn(){},info(){},debug(){}};
export const getEnv=()=>({});
export const getAssetsUrl=(value:string)=>value;
export class UserProfileService{async getUserProfile(){return {};}}
export class UserService{async searchUsers(){return {items:[]};}}

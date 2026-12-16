const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const filename = path.resolve('.scratch/task-node-status/fixture.cjs');
let source = fs.readFileSync(filename, 'utf8');
const declaration = source.match(/const entry = ("(?:[^"\\]|\\.)*");/);
let entry = JSON.parse(declaration[1]);
entry = entry.replace('window.posts=[];', `
const photo={name:'隔离照片.jpg',url:'https://example.com/photo.jpg',filePath:'photo.jpg'};
if(scene==='construction'){
 window.doc.appointmentAt=at;
 window.doc.state.signIn={time:at,longitude:113,latitude:23,address:'隔离地点'};
 window.doc.requirements=[...CONSTRUCTION_BASE_REQUIREMENTS,{key:'process1',label:'清单过程照',min:1,max:2,stage:'process'}];
}
if(scene==='debugging'){
 window.doc.state.appointmentAt=at;
 window.doc.state.visits=[{at,longitude:113,latitude:23,address:'隔离地点',staffId:'fixture',userId:'fixture',outAt:null,outFile:null,signFile:null}];
 window.doc.fields.values.subsystemIds=['s1'];
 window.doc.fields.subsystems=[{id:'s1',name:'隔离子系统',productType:'停车收费',source:'base',photoCategories:['0'],missingFields:[]}];
 window.doc.inspectionContext={constructionInternal:false,checklistStatus:'not_applicable',files:[]};
}
const stored=sessionStorage.getItem(scene);
if(stored)window.doc=JSON.parse(stored);
window.posts=[];
`);
entry = entry.replace("window.doc.revision++;", "window.doc.revision++;sessionStorage.setItem(scene,JSON.stringify(window.doc));");
source = source.replace(declaration[0], 'const entry = ' + JSON.stringify(entry) + ';');
source = source.replace("getDataloom=()=>{}", "getDataloom=async()=>({storage:{from:()=>({uploadFile:async file=>({error:null,data:{download_url:'https://example.com/'+file.name,file_path:file.name}})})}})");
source = source.replace("5198", "5317");
const mod = new Module(filename, module);
mod.paths = Module._nodeModulePaths(process.cwd());
mod._compile(source, filename);

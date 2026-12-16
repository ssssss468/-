const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const storageModule=new Module(root+'/shared/delivery-source/storage-url.ts',module);
storageModule._compile(ts.transpileModule(fs.readFileSync(storageModule.filename||root+'/shared/delivery-source/storage-url.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,root+'/shared/delivery-source/storage-url.ts');
const {deliveryStorageUrl}=storageModule.exports;

test('gateway attachment URL preserves encoded paths and repairs the duplicated app route',()=>{
 const origin='https://m9odojouw5.feishuapp.com';
 const gateway='/spark/app/app_17jva2s4uvj/runtime/api/v1/storage/object/bucket/folder%2Fphoto.png?download=1#preview';
 assert.equal(deliveryStorageUrl(gateway,origin),origin+gateway);
 assert.equal(deliveryStorageUrl(origin+'/app/app_17jva2s4uvj'+gateway,origin),origin+gateway);
 assert.equal(deliveryStorageUrl('https://example.com/file.pdf?x=1',origin),'https://example.com/file.pdf?x=1');
 assert.equal(deliveryStorageUrl('/app/other/spark/app/app_17jva2s4uvj/runtime/api/v1/storage/object/b/f',origin),origin+'/app/other/spark/app/app_17jva2s4uvj/runtime/api/v1/storage/object/b/f');
});

test('uploaded relative storage reference becomes a valid construction save payload', async () => {
  process.env.CLIENT_BASE_PATH = '/app/app_17jva2s4uvj';
  const priorWindow = global.window;
  global.window = {location:{origin:'https://m9odojouw5.feishuapp.com'}};
  try {
    const {resolveAppUrl} = await import('@lark-apaas/client-toolkit/utils/resolveAppUrl');
    const relative = '/spark/app/app_17jva2s4uvj/runtime/api/v1/storage/object/bucket/construction%2Ft%2Ftest.png';
    const mutations = [];
    const file = root+'/client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel.tsx';
    const m = new Module(file, module); m.paths = Module._nodeModulePaths(root);
    const original = m.require.bind(m);
    const component = p => React.createElement('div',null,p.children);
    m.require = id => {
      if(id==='react')return {...React,useEffect:()=>{},useRef:()=>({current:null}),useState:v=>[v,()=>{}]};
      if(id==='@tanstack/react-query')return {
        useQuery:()=>({isLoading:true}),useQueryClient:()=>({}),
        useMutation:options=>{mutations.push(options);return {isPending:false};}
      };
      if(id.includes('/dataloom'))return {getDataloom:async()=>({storage:{from:()=>({uploadFile:async(_,options)=>({error:null,data:{download_url:relative,file_path:options.filePath}})})}})};
      if(id.includes('tools/storage'))return {getDefaultBucketId:()=> 'bucket'};
      if(id.includes('resolveAppUrl'))return {resolveAppUrl};
      if(id==='qrcode')return {};
      if(id==='sonner')return {toast:{}};
      if(id==='@shared/delivery-source/storage-url')return {deliveryStorageUrl};
      if(id.startsWith('@shared/'))return {};
      if(id.includes('/useExecutionGuard'))return {useExecutionGuard:()=>{}};
      if(id.includes('/ui/'))return new Proxy({},{get:()=>component});
      if(id.startsWith('@client/')||id.startsWith('@lark-apaas/')||id.startsWith('.'))return new Proxy({__esModule:true,default:component},{get:(o,k)=>k in o?o[k]:component});
      return original(id);
    };
    m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}
    }).outputText,file);
    renderToStaticMarkup(React.createElement(m.exports.default,{ticket:{id:'t',currentNode:'construction'}}));
    const upload = mutations[1];
    assert(upload?.mutationFn, 'real panel upload handler should be registered');
    const uploaded = await upload.mutationFn({category:'before',file:{name:'TEST-upload.png'}});
    assert.equal(uploaded.file.url,'https://m9odojouw5.feishuapp.com'+relative);
    const schemas=new Map();
    // Compile shared schemas as CJS; keep their actual validators, not a replica.
    function schema(filePath){
      filePath=path.resolve(filePath);if(schemas.has(filePath))return schemas.get(filePath).exports;
      const n=new Module(filePath,module);schemas.set(filePath,n);n.paths=Module._nodeModulePaths(root);
      const req=n.require.bind(n);n.require=id=>id.startsWith('.')?schema(path.resolve(path.dirname(filePath),id)+'.ts'):req(id);
      n._compile(ts.transpileModule(fs.readFileSync(filePath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filePath);
      return n.exports;
    }
    const {constructionCommandSchema}=schema(root+'/shared/delivery-source/construction-execution.ts');
    assert.equal(constructionCommandSchema.safeParse({action:'save',revision:1,draft:{files:{before:[uploaded.file]}}}).success,true);
    assert.equal(constructionCommandSchema.safeParse({action:'save',revision:1,draft:{files:{before:[{...uploaded.file,url:relative}]}}}).success,false);
  } finally {
    global.window = priorWindow;
    delete process.env.CLIENT_BASE_PATH;
  }
});

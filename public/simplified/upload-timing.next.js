/* Local diagnostics only: durations/status/byte counts, never photographs or credentials. */
(() => {
  const originalFetch=window.fetch;
  const state=window.LitenUploadTiming={samples:[],failed:false,started:0};
  document.addEventListener('change', event => {
    if(event.target.type==='file' && event.target.files?.length){state.started=performance.now();state.failed=false;}
  }, true);
  window.fetch=async function(input,options){
    const url=typeof input==='string'?input:input.url;
    if(!/\/api\/v1\/(?:(?:portraits|pets|groups)\/analyze|groups\/foyer\/intake)(?:\?|$)/.test(url||''))return originalFetch.apply(this,arguments);
    const start=performance.now();state.failed=false;
    const sample={path:new URL(url,location.href).pathname,preprocessMs:state.started?start-state.started:null,requestBytes:typeof options?.body==='string'?new Blob([options.body]).size:null};
    try{
      const response=await originalFetch.apply(this,arguments);
      sample.responseMs=performance.now()-start;sample.status=response.status;
      state.failed=!response.ok;
      return response;
    }catch(error){state.failed=true;sample.responseMs=performance.now()-start;sample.status=0;throw error;}
    finally{state.samples.push(sample);if(state.samples.length>20)state.samples.shift();}
  };
})();

/** Memory-only deletion session; standard .js MIME on static hosts. */
export class DeletionClient {
  constructor(fetcher=fetch,origin='https://204.168.170.10:8443') {
    this.fetcher=fetcher;this.origin=origin;this.session=null;this.challenge=null;
    this.busy=false;this.accepted=null;
  }
  async call(method,path,body) {
    const response=await this.fetcher(this.origin+'/v1'+path,{
      method,mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json',...(this.session?{Authorization:'Bearer '+this.session.accessToken}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(25000),
    });
    let value;try{value=await response.json();}catch{throw new Error('SERVICE_UNAVAILABLE');}
    if(!response.ok) {
      const code=['DELETION_RECEIPT_NOT_FOUND','ACCOUNT_NOT_FOUND','CHALLENGE_UNAVAILABLE',
        'ACCOUNT_DELETION_NOT_ENABLED','WEB_ORIGIN_NOT_ALLOWED'].includes(value?.title)?value.title:'SERVICE_UNAVAILABLE';
      throw new Error(code);
    }
    return value;
  }
  validateReceipt(value) {
    if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value?.requestId)||
      !['requested','completed'].includes(value?.status))throw new Error('SERVICE_UNAVAILABLE');
    return value;
  }
  async start() {
    if(this.busy)throw new Error('BUSY');this.busy=true;
    try {
      if(!this.session) {
        const value=await this.call('POST','/installations',{platform:'web'});
        if(!/^[A-Za-z0-9_-]{43}$/.test(value?.accessToken))throw new Error('SERVICE_UNAVAILABLE');
        this.session={accessToken:value.accessToken};
      }
      try {this.accepted=this.validateReceipt(await this.call('GET','/me/deletion'));return {accepted:this.accepted};}
      catch(error){if(error.message!=='DELETION_RECEIPT_NOT_FOUND')throw error;}
      this.challenge=await this.call('POST','/auth/google/challenges',{});
      if(!/^[A-Za-z0-9_-]{43}$/.test(this.challenge?.nonce)||
        !/^[a-f0-9-]{36}$/i.test(this.challenge?.id))throw new Error('SERVICE_UNAVAILABLE');
      return {nonce:this.challenge.nonce};
    } finally {this.busy=false;}
  }
  async confirm(idToken) {
    if(this.busy||!this.challenge)throw new Error('BUSY');this.busy=true;
    try {
      if(typeof idToken!=='string'||idToken.length<32||idToken.length>16384)throw new Error('SERVICE_UNAVAILABLE');
      this.accepted=this.validateReceipt(await this.call('DELETE','/me',{
        challengeId:this.challenge.id,idToken,confirmation:'delete-stop-this-planet',
      }));
      return this.accepted;
    } finally {this.busy=false;}
  }
}

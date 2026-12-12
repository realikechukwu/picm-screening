// Load private drafts only on demand. Screening never waits for this request.
let extractionPack
async function extraction(){
 const root=$('#view'),owner=user.id
 if(owner!==1)return
 root.textContent='Opening extraction…'
 try{
  const pack=extractionPack||await resource('extraction')
  if(!root.isConnected||user?.id!==owner)return
  extractionPack=pack
  standardReview(pack)
 }catch(err){
  if(root.isConnected)root.innerHTML='<p>'+esc(err.message)+'</p>'+btn('PICM Extraction','Retry','light')
 }
}

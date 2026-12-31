// Distinguish stale/deleted deployment chunks from actual GPU context failures.
export function previewFailure(error){
  const detail=error instanceof Error?error.message:String(error||'Unbekannter Fehler')
  if(/dynamically imported module|importing a module script failed|loading chunk .*failed|unable to preload css|failed to load module script/i.test(detail))return {
    kind:'assets',message:'Die 3D-Dateien konnten nicht geladen werden. Die Seite wurde möglicherweise aktualisiert. Bitte mit Strg+F5 neu laden. Die 2D-Planung bleibt nutzbar.'}
  if(/error creating webgl context|webgl\s*2?\s*(is not supported|not available)|webgl2renderingcontext is not defined/i.test(detail))return {
    kind:'webgl',message:'Der Browser konnte keinen WebGL-2-Kontext starten. Bitte die Grafikbeschleunigung im Browser prüfen. Die 2D-Planung bleibt nutzbar. Details: '+detail}
  return {kind:'initialization',message:'3D konnte nicht gestartet werden. Die 2D-Planung bleibt nutzbar. Details: '+detail}
}

import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {build} from 'vite'

// A single local script allows file:// use without module fetches.
const result=await build({build:{
  write:false,
  lib:{entry:'src/main.js',formats:['iife'],name:'ShelfPlanner'},
  rollupOptions:{output:{inlineDynamicImports:true}}
}})
const script=result[0].output.find(file=>file.type==='chunk').code
const read=file=>readFileSync(file,'utf8')
mkdirSync('dist-offline',{recursive:true})
writeFileSync('dist-offline/index.html',read('index.html')
  .replace('<link rel="stylesheet" href="/src/styles/main.css">','<style>'+read('src/styles/main.css')+'</style>')
  .replace('<script type="module" src="/src/main.js"></script>',()=>'<script>'+script.replaceAll('</script','<\\/script')+'</script>'))

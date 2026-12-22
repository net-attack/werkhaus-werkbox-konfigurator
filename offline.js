import {readFileSync,writeFileSync} from 'node:fs'
import {build} from 'vite'

// A single local script allows file:// use without module fetches.
const result=await build({build:{
  write:false,
  lib:{entry:'main.js',formats:['iife'],name:'ShelfPlanner'},
  rollupOptions:{output:{inlineDynamicImports:true}}
}})
const script=result[0].output.find(file=>file.type==='chunk').code
const read=file=>readFileSync(file,'utf8')
writeFileSync('viewer.html',read('index.html')
  .replace('<link rel="stylesheet" href="/style.css">','<style>'+read('style.css')+'</style>')
  .replace('<script type="module" src="/main.js"></script>',()=>'<script>'+script.replaceAll('</script','<\\/script')+'</script>'))

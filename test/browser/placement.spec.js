import {test,expect} from '@playwright/test'

test('native catalog drag creates the first box and preserves placement undo',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  const source=page.locator('#library [data-id="wh5008"]'),drawing=page.locator('#drawing')
  await expect(source).toBeVisible()
  await source.dragTo(drawing)
  await expect(drawing.locator('[data-index="0"]')).toBeVisible()
  await expect(page.locator('#project-tree')).toContainText('Box 1')
  const original=await page.evaluate(()=>JSON.parse(localStorage.getItem('werkbox-plan-v1')).items)
  const box=drawing.locator('[data-index="0"]'),before=await box.getAttribute('transform'),bounds=await box.boundingBox()
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2)
  await page.mouse.down()
  await page.mouse.move(bounds.x+bounds.width/2+180,bounds.y+bounds.height/2,{steps:10})
  await page.mouse.up()
  await expect(box).not.toHaveAttribute('transform',before)
  await page.locator('#undo').click()
  // Undo refits the view, so check the saved coordinates rather than screen positions.
  const download=page.waitForEvent('download')
  await page.locator('#save').click()
  const file=await download,stream=await file.createReadStream(),chunks=[]
  for await(const chunk of stream)chunks.push(chunk)
  const data=JSON.parse(Buffer.concat(chunks).toString()),items=Array.isArray(data)?data:data.items
  expect(items).toEqual(original)
  await page.locator('#undo').click()
  await expect(drawing.locator('[data-index="0"]')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a compatible insert can be dragged onto a placed box',async({page})=>{
  await page.goto('/')
  await page.locator('#library [data-id="wh5008"]').dragTo(page.locator('#drawing'))
  await page.locator('#query').fill('Kreuz')
  const insert=page.locator('#library [data-id="wb8567"]')
  await expect(insert).toBeVisible()
  await insert.dragTo(page.locator('#drawing [data-index="0"]'))
  await expect(page.locator('#project-tree')).toContainText('Kreuz')
})

test('a missing lazy-loaded renderer prompts a reload instead of blaming WebGL',async({page})=>{
  await page.route('**/src/rendering/preview.js',route=>route.fulfill({status:404,body:'Not found'}))
  await page.goto('/')
  const dialog=page.waitForEvent('dialog')
  await page.locator('#solid').click()
  const message=await dialog
  expect(message.message()).toContain('3D-Dateien')
  expect(message.message()).toContain('Strg+F5')
  expect(message.message()).not.toContain('benötigt WebGL')
  await message.accept()
  await expect(page.locator('#drawing')).toBeVisible()
  await expect(page.locator('#solid')).toBeEnabled()
})

test('shopping print is visible independently of collapsed sidebars and cites the PDF URL',async({page},testInfo)=>{
  await page.goto('/')
  await page.locator('#sample').click()
  const source='https://www.werkhaus.de/werkbox-regalkonfigurator-ausdrucken.pdf'
  await expect(page.locator('#prices a')).toHaveAttribute('href',source)
  await expect(page.locator('#total')).not.toContainText('2024')
  // Native Ctrl+P also works when the shopping disclosure and sidebars are closed.
  await page.locator('#panels').click()
  await page.emulateMedia({media:'print'})
  const sheet=page.locator('#shopping-print')
  await expect(sheet).toBeVisible()
  await expect(page.locator('body>main')).toBeHidden()
  await expect(sheet.locator('tbody')).toContainText('WERKBOX')
  await expect(sheet.locator('tfoot')).toContainText('€')
  await expect(sheet).toContainText(source)
  const pdf=await page.pdf({path:testInfo.outputPath('shopping-list.pdf'),preferCSSPageSize:true})
  expect(pdf.length).toBeGreaterThan(5000)
  await page.emulateMedia({media:'screen'})
  await expect(sheet).toBeHidden()
  await expect(page.locator('body>main')).toBeVisible()
})

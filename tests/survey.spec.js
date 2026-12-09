import {test,expect} from '@playwright/test';
import {pixelToLngLat,surveyItems,surveySources,surveyCollection} from '../src/data/jamsilSurvey.js';

test('review data preserves georeference, provenance, and unresolved height',()=>{
  const center=pixelToLngLat([500,500]);
  expect(center[0]).toBeCloseTo(127.0719,6);expect(center[1]).toBeCloseTo(37.5122,6);
  const north=pixelToLngLat([500,0]),east=pixelToLngLat([1000,500]);
  expect(north[1]).toBeGreaterThan(center[1]);expect(east[0]).toBeGreaterThan(center[0]);
  for(const item of surveyItems)for(const id of item.sources)expect(surveySources.some(s=>s.id===id)).toBe(true);
  const board=surveyItems.find(i=>i.id==='scoreboard');
  expect(board.baseElevationM).toBeNull();expect(board.geometryApproved).toBe(false);
  expect(surveyCollection.features).toHaveLength(5);
  expect(surveySources.find(s=>s.id==='screen').kind).toBe('historical-report');
});

test('Jamsil review toggles, moves to evidence, restores national map, and works on mobile',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/legacy.html');
  await expect(page.locator('.map-loading')).toHaveCount(0,{timeout:30000});
  await expect(page.getByRole('region',{name:'잠실 배치 검증'})).toHaveCount(0);
  const map=page.locator('.continuous-map');const instance=await map.getAttribute('data-map-instance');
  await page.getByRole('button',{name:'구장으로 확대',exact:true}).click();
  const panel=page.getByRole('region',{name:'잠실 배치 검증'});
  await expect(panel).toBeVisible({timeout:20000});
  await expect.poll(async()=>Number(await map.getAttribute('data-zoom'))).toBeGreaterThan(17.9);
  await panel.getByRole('button',{name:'위에서 대조',exact:true}).click();
  await expect.poll(async()=>Number(await map.getAttribute('data-pitch'))).toBeLessThan(1);
  await panel.getByRole('button',{name:'중앙 전광판 위치 후보',exact:true}).click();
  await expect(panel).toHaveAttribute('data-selected-feature','scoreboard');
  await expect(panel.locator('.survey-warning')).toContainText('설치 높이');
  await expect(panel.locator('.survey-source-links a')).toHaveCount(3);
  await panel.getByRole('button',{name:'판독선 켜짐',exact:true}).click();
  await expect(panel.getByRole('button',{name:'판독선 꺼짐',exact:true})).toHaveAttribute('aria-pressed','false');
  await panel.getByRole('button',{name:'판독선 꺼짐',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'경기 센터 닫기',exact:true}).click();
  await expect(panel).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await panel.getByRole('button',{name:'홈플레이트 영상 판독',exact:true}).click();
  await expect(panel).toHaveAttribute('data-selected-feature','home');
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('.park-switcher').getByRole('button',{name:/고척/}).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole('button',{name:'전국 지도로',exact:true}).click();
  await expect.poll(async()=>Number(await map.getAttribute('data-zoom')),{timeout:20000}).toBeLessThan(6.4);
  await expect(map).toHaveAttribute('data-map-instance',instance);
  expect(errors).toEqual([]);
});

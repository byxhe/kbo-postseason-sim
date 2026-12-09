import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',workers:1,timeout:45000,use:{baseURL:'http://localhost:5173',channel:'chrome',headless:true,viewport:{width:1440,height:1000}},webServer:{command:'npm run dev',url:'http://localhost:5173',reuseExistingServer:true}});

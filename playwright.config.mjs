import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {defineConfig,devices} from '@playwright/test';
export default defineConfig({testDir:'./browser',timeout:45000,expect:{timeout:12000},workers:1,reporter:[['list'],['html',{open:'never'}]],use:{baseURL:'http://127.0.0.1:8787',trace:'retain-on-failure'},projects:[{name:'desktop',use:{...devices['Desktop Chrome']}},{name:'mobile-chromium',use:{...devices['Pixel 7'],defaultBrowserType:'chromium'}}],webServer:{command:'node server.js',url:'http://127.0.0.1:8787',reuseExistingServer:false,env:{STARLIGHT_TEST_FIXTURES:'1',STARLIGHT_DATA:mkdtempSync(join(tmpdir(),'starlight-browser-'))},timeout:15000}});

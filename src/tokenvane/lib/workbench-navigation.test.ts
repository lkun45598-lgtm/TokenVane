import {afterEach,describe,expect,it} from "vitest";
import {isManagementView,parseView,readStoredView,storeView,VIEW_STORAGE_KEY} from "@/lib/navigation";

afterEach(()=>localStorage.clear());
describe('usage-first workbench navigation',()=>{
  it('opens Home for new users and does not inherit the old client-centric navigation',()=>{
    localStorage.setItem('cc-switch-last-view','providers');
    expect(readStoredView()).toBe('home');
    storeView('analytics');expect(readStoredView()).toBe('analytics');
    localStorage.setItem(VIEW_STORAGE_KEY,'removed-page');expect(readStoredView()).toBe('home');
  });
  it('preserves management routes and separates them from usage, accounts and sources',()=>{
    for(const view of ['providers','mcp','skills','skillsDiscovery','plugins','prompts','sessions','apps','usage','management'] as const){expect(parseView(view)).toBe(view);expect(isManagementView(view)).toBe(true);}
    for(const view of ['home','analytics','auth','sources','pricing','settings'] as const)expect(isManagementView(view)).toBe(false);
  });
});

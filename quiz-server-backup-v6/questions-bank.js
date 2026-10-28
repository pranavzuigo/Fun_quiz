// Auto-generated 75 curated questions across 5 categories
// Categories: Friends, Trust, Couples, Family, Fun
const ICONS = {
  "fries": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fef3c7%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2025)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M15%2050%20L25%20105%20L75%20105%20L85%2050%20Z%22%20fill%3D%22%23e11d48%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M25%2065%20Q50%2085%2075%2065%22%20fill%3D%22%23be123c%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2225%22%20y%3D%2210%22%20width%3D%2210%22%20height%3D%2250%22%20rx%3D%223%22%20fill%3D%22%23fbbf24%22%20transform%3D%22rotate(-10%2030%2035)%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2240%22%20y%3D%225%22%20width%3D%2210%22%20height%3D%2255%22%20rx%3D%223%22%20fill%3D%22%23f59e0b%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2252%22%20y%3D%228%22%20width%3D%2210%22%20height%3D%2252%22%20rx%3D%223%22%20fill%3D%22%23fbbf24%22%20transform%3D%22rotate(8%2057%2034)%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2265%22%20y%3D%2218%22%20width%3D%229%22%20height%3D%2242%22%20rx%3D%223%22%20fill%3D%22%23f59e0b%22%20transform%3D%22rotate(18%2069%2039)%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2218%22%20y%3D%2222%22%20width%3D%229%22%20height%3D%2238%22%20rx%3D%223%22%20fill%3D%22%23f59e0b%22%20transform%3D%22rotate(-20%2022%2041)%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "pizza": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23ffedd5%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2020)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M50%2010%20L95%2095%20Q50%20115%205%2095%20Z%22%20fill%3D%22%23f59e0b%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M5%2095%20Q50%20115%2095%2095%20Q50%20125%205%2095%22%20fill%3D%22%23d97706%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2255%22%20r%3D%229%22%20fill%3D%22%23dc2626%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2235%22%20cy%3D%2280%22%20r%3D%228%22%20fill%3D%22%23dc2626%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2268%22%20cy%3D%2275%22%20r%3D%228.5%22%20fill%3D%22%23dc2626%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2242%22%20y%3D%2232%22%20width%3D%227%22%20height%3D%227%22%20rx%3D%222%22%20fill%3D%22%2315803d%22%20transform%3D%22rotate(25%2045%2035)%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2255%22%20y%3D%2270%22%20width%3D%226%22%20height%3D%226%22%20rx%3D%222%22%20fill%3D%22%2315803d%22%20transform%3D%22rotate(10%2058%2073)%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2230%22%20y%3D%2260%22%20width%3D%226%22%20height%3D%226%22%20rx%3D%222%22%20fill%3D%22%2315803d%22%20transform%3D%22rotate(-15%2033%2063)%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "chocolate": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fef2f2%22%2F%3E%3Cg%20transform%3D%22translate(32%2C%2028)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2210%22%20y%3D%2210%22%20width%3D%2276%22%20height%3D%2284%22%20rx%3D%226%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2216%22%20y%3D%2216%22%20width%3D%2230%22%20height%3D%2234%22%20rx%3D%224%22%20fill%3D%22%2392400e%22%20stroke%3D%22%235c2406%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2250%22%20y%3D%2216%22%20width%3D%2230%22%20height%3D%2234%22%20rx%3D%224%22%20fill%3D%22%2392400e%22%20stroke%3D%22%235c2406%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2216%22%20y%3D%2254%22%20width%3D%2230%22%20height%3D%2234%22%20rx%3D%224%22%20fill%3D%22%2392400e%22%20stroke%3D%22%235c2406%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2250%22%20y%3D%2254%22%20width%3D%2230%22%20height%3D%2234%22%20rx%3D%224%22%20fill%3D%22%2392400e%22%20stroke%3D%22%235c2406%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "freeFood": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f0fdf4%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2255%22%20cy%3D%2290%22%20rx%3D%2250%22%20ry%3D%2216%22%20fill%3D%22%23e2e8f0%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2255%22%20cy%3D%2285%22%20rx%3D%2246%22%20ry%3D%2214%22%20fill%3D%22%23fff%22%20stroke%3D%22%23cbd5e1%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2235%22%20cy%3D%2265%22%20r%3D%2210%22%20fill%3D%22%23f87171%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2260%22%20r%3D%2212%22%20fill%3D%22%2334d399%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2275%22%20cy%3D%2265%22%20r%3D%2210%22%20fill%3D%22%23fbbf24%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2235%22%20y1%3D%2240%22%20x2%3D%2235%22%20y2%3D%2280%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2255%22%20y1%3D%2235%22%20x2%3D%2255%22%20y2%3D%2280%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2275%22%20y1%3D%2240%22%20x2%3D%2275%22%20y2%3D%2280%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2255%22%20y%3D%2224%22%20font-size%3D%2214%22%20font-weight%3D%22bold%22%20fill%3D%22%23e11d48%22%20text-anchor%3D%22middle%22%3EFREE!%3C%2Ftext%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "icecream": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fff1f2%22%2F%3E%3Cg%20transform%3D%22translate(35%2C%2020)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M45%2055%20L25%20115%20L65%20115%20Z%22%20fill%3D%22%23d97706%22%20transform%3D%22rotate(180%2045%2085)%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2245%22%20cy%3D%2242%22%20r%3D%2224%22%20fill%3D%22%23f43f5e%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2235%22%20cy%3D%2250%22%20r%3D%2214%22%20fill%3D%22%23ec4899%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2250%22%20r%3D%2214%22%20fill%3D%22%23f43f5e%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2245%22%20cy%3D%2218%22%20r%3D%226%22%20fill%3D%22%23be123c%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "noodles": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fff7ed%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M15%2055%20C15%20100%2095%20100%2095%2055%20Z%22%20fill%3D%22%23ea580c%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2255%22%20cy%3D%2255%22%20rx%3D%2240%22%20ry%3D%2212%22%20fill%3D%22%23fbbf24%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M30%2045%20Q55%2025%2075%2048%22%20stroke%3D%22%23fef08a%22%20stroke-width%3D%224%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M35%2052%20Q60%2035%2080%2055%22%20stroke%3D%22%23fef08a%22%20stroke-width%3D%224%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2260%22%20y1%3D%2210%22%20x2%3D%22105%22%20y2%3D%2240%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2270%22%20y1%3D%228%22%20x2%3D%22110%22%20y2%3D%2235%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "homeCooking": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23ecfdf5%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%2248%22%20fill%3D%22%23e2e8f0%22%20stroke%3D%22%2394a3b8%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2240%22%20cy%3D%2245%22%20r%3D%2222%22%20fill%3D%22%23fde68a%22%20stroke%3D%22%23d97706%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2275%22%20cy%3D%2245%22%20r%3D%2214%22%20fill%3D%22%2386efac%22%20stroke%3D%22%2316a34a%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2260%22%20cy%3D%2278%22%20r%3D%2216%22%20fill%3D%22%23fca5a5%22%20stroke%3D%22%23dc2626%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2240%22%20y%3D%2249%22%20font-size%3D%2210%22%20text-anchor%3D%22middle%22%20fill%3D%22%2378350f%22%20font-weight%3D%22bold%22%3ERoti%3C%2Ftext%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "biryani": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fefce8%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M15%2060%20C15%2095%2095%2095%2095%2060%20Z%22%20fill%3D%22%23b45309%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2255%22%20cy%3D%2260%22%20rx%3D%2240%22%20ry%3D%2214%22%20fill%3D%22%23f59e0b%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M25%2058%20Q55%2040%2085%2058%22%20fill%3D%22%23fef08a%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2242%22%20cy%3D%2254%22%20r%3D%226%22%20fill%3D%22%23dc2626%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2268%22%20cy%3D%2252%22%20r%3D%227%22%20fill%3D%22%23b91c1c%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2255%22%20cy%3D%2248%22%20rx%3D%228%22%20ry%3D%224%22%20fill%3D%22%2315803d%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "movie": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f1f5f9%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2030)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2210%22%20y%3D%2220%22%20width%3D%2280%22%20height%3D%2260%22%20rx%3D%228%22%20fill%3D%22%231e293b%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2242%2C38%2065%2C50%2042%2C62%22%20fill%3D%22%23f43f5e%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M20%2012%20L80%2012%22%20stroke%3D%22%2364748b%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "gaming": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23e0e7ff%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2030)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2210%22%20y%3D%2215%22%20width%3D%2290%22%20height%3D%2255%22%20rx%3D%2220%22%20fill%3D%22%234f46e5%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2235%22%20cy%3D%2242%22%20r%3D%2210%22%20fill%3D%22%23312e81%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M35%2036%20L35%2048%20M29%2042%20L41%2042%22%20stroke%3D%22%23fff%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2280%22%20cy%3D%2238%22%20r%3D%224.5%22%20fill%3D%22%23f43f5e%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2270%22%20cy%3D%2246%22%20r%3D%224.5%22%20fill%3D%22%2310b981%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "beach": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23e0f2fe%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2280%22%20cy%3D%2235%22%20r%3D%2218%22%20fill%3D%22%23f59e0b%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M5%2080%20Q55%2060%20105%2085%20L105%20105%20L5%20105%20Z%22%20fill%3D%22%23fde047%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M10%20100%20Q55%2085%20105%20100%22%20stroke%3D%22%2338bdf8%22%20stroke-width%3D%228%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M35%2080%20Q40%2040%2050%2030%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%224%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M50%2030%20Q35%2025%2030%2035%20M50%2030%20Q65%2025%2070%2035%20M50%2030%20Q50%2015%2045%2010%22%20stroke%3D%22%2315803d%22%20stroke-width%3D%223%22%20fill%3D%22none%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "travel": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23e0f2fe%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%2242%22%20fill%3D%22%230284c7%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M25%2045%20Q40%2030%2065%2035%20Q85%2045%2080%2070%20Q60%2085%2035%2075%20Z%22%20fill%3D%22%2310b981%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M20%2030%20L55%2055%20L90%2020%20L80%2050%20L100%2065%20L70%2065%20L55%2095%20L50%2070%20L20%2070%20Z%22%20fill%3D%22%23fff%22%20transform%3D%22scale(0.7)%20translate(25%2C%2020)%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "mansion": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23ffe4e6%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2255%2C15%2010%2C48%20100%2C48%22%20fill%3D%22%23e11d48%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2220%22%20y%3D%2248%22%20width%3D%2270%22%20height%3D%2252%22%20fill%3D%22%23f8fafc%22%20stroke%3D%22%23cbd5e1%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2245%22%20y%3D%2270%22%20width%3D%2220%22%20height%3D%2230%22%20rx%3D%223%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2228%22%20y%3D%2256%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%222%22%20fill%3D%22%2338bdf8%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2268%22%20y%3D%2256%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%222%22%20fill%3D%22%2338bdf8%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "supercar": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fee2e2%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2035)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M10%2050%20Q25%2030%2045%2028%20L75%2028%20Q95%2038%20102%2052%20L105%2062%20L5%2062%20Z%22%20fill%3D%22%23dc2626%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2230%22%20cy%3D%2262%22%20r%3D%2212%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2230%22%20cy%3D%2262%22%20r%3D%225%22%20fill%3D%22%2394a3b8%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2282%22%20cy%3D%2262%22%20r%3D%2212%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2282%22%20cy%3D%2262%22%20r%3D%225%22%20fill%3D%22%2394a3b8%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M42%2032%20L72%2032%20L78%2045%20L38%2045%20Z%22%20fill%3D%22%2338bdf8%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "heart": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23ffe4e6%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2030)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M50%2085%20C10%2055%200%2025%2025%2010%20C38%202%2048%2012%2050%2018%20C52%2012%2062%202%2075%2010%20C100%2025%2090%2055%2050%2085%20Z%22%20fill%3D%22%23e11d48%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "candlelight": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fefce8%22%2F%3E%3Cg%20transform%3D%22translate(35%2C%2025)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2235%22%20y%3D%2245%22%20width%3D%2220%22%20height%3D%2260%22%20rx%3D%224%22%20fill%3D%22%23fde047%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M45%2045%20Q40%2028%2045%2020%20Q50%2028%2045%2045%22%20fill%3D%22%23ea580c%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2245%22%20cy%3D%2230%22%20r%3D%224%22%20fill%3D%22%23fbbf24%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "coffee": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fef3c7%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2030)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M15%2030%20L25%2085%20Q50%2095%2075%2085%20L85%2030%20Z%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M80%2040%20Q100%2040%2095%2065%20Q90%2080%2075%2075%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%225%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M35%2015%20Q40%205%2045%2015%22%20stroke%3D%22%2394a3b8%22%20stroke-width%3D%222%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M55%2015%20Q60%205%2065%2015%22%20stroke%3D%22%2394a3b8%22%20stroke-width%3D%222%22%20fill%3D%22none%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "books": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23eff6ff%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2030)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2215%22%20y%3D%2265%22%20width%3D%2280%22%20height%3D%2215%22%20rx%3D%223%22%20fill%3D%22%232563eb%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2220%22%20y%3D%2246%22%20width%3D%2270%22%20height%3D%2215%22%20rx%3D%223%22%20fill%3D%22%23dc2626%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2225%22%20y%3D%2227%22%20width%3D%2260%22%20height%3D%2215%22%20rx%3D%223%22%20fill%3D%22%2316a34a%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "stargaze": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f8fafc%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%2245%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2280%22%20cy%3D%2235%22%20r%3D%2210%22%20fill%3D%22%23fef08a%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2235%2C30%2038%2C38%2046%2C38%2040%2C43%2042%2C51%2035%2C46%2028%2C51%2030%2C43%2024%2C38%2032%2C38%22%20fill%3D%22%23fff%22%20transform%3D%22scale(0.7)%20translate(15%2C10)%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2265%2C65%2067%2C71%2073%2C71%2068%2C75%2070%2C81%2065%2C77%2060%2C81%2062%2C75%2057%2C71%2063%2C71%22%20fill%3D%22%23fff%22%20transform%3D%22scale(0.6)%20translate(30%2C20)%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "gift": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fff1f2%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2025)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2215%22%20y%3D%2245%22%20width%3D%2270%22%20height%3D%2260%22%20rx%3D%226%22%20fill%3D%22%23e11d48%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2210%22%20y%3D%2232%22%20width%3D%2280%22%20height%3D%2216%22%20rx%3D%224%22%20fill%3D%22%23be123c%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2244%22%20y%3D%2232%22%20width%3D%2212%22%20height%3D%2273%22%20fill%3D%22%23fbbf24%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2242%22%20cy%3D%2222%22%20r%3D%2210%22%20fill%3D%22%23fbbf24%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2258%22%20cy%3D%2222%22%20r%3D%2210%22%20fill%3D%22%23fbbf24%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "petCat": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fff7ed%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2265%22%20r%3D%2232%22%20fill%3D%22%23f97316%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2225%2C45%2015%2C15%2045%2C35%22%20fill%3D%22%23ea580c%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2275%2C45%2085%2C15%2055%2C35%22%20fill%3D%22%23ea580c%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2238%22%20cy%3D%2260%22%20r%3D%225%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2262%22%20cy%3D%2260%22%20r%3D%225%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2250%2C68%2046%2C74%2054%2C74%22%20fill%3D%22%23fda4af%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "petDog": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fefce8%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2260%22%20r%3D%2232%22%20fill%3D%22%23a16207%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2222%22%20cy%3D%2255%22%20rx%3D%2210%22%20ry%3D%2224%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2278%22%20cy%3D%2255%22%20rx%3D%2210%22%20ry%3D%2224%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2240%22%20cy%3D%2255%22%20r%3D%225%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2260%22%20cy%3D%2255%22%20r%3D%225%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2250%22%20cy%3D%2272%22%20rx%3D%2210%22%20ry%3D%227%22%20fill%3D%22%230f172a%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "lockSecret": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23fef3c7%22%2F%3E%3Cg%20transform%3D%22translate(35%2C%2025)%22%3E%0A%20%20%20%20%3Crect%20x%3D%2215%22%20y%3D%2245%22%20width%3D%2260%22%20height%3D%2255%22%20rx%3D%2210%22%20fill%3D%22%23f59e0b%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M28%2045%20L28%2026%20C28%2014%2062%2014%2062%2026%20L62%2045%22%20stroke%3D%22%2394a3b8%22%20stroke-width%3D%228%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2245%22%20cy%3D%2270%22%20r%3D%226%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2245%22%20y1%3D%2274%22%20x2%3D%2245%22%20y2%3D%2284%22%20stroke%3D%22%2378350f%22%20stroke-width%3D%224%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "teleport": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f5f3ff%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%2242%22%20stroke%3D%22%238b5cf6%22%20stroke-width%3D%226%22%20stroke-dasharray%3D%2210%208%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2255%2C20%2065%2C45%2090%2C55%2065%2C65%2055%2C90%2045%2C65%2020%2C55%2045%2C45%22%20fill%3D%22%23c4b5fd%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "invisibility": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f8fafc%22%2F%3E%3Cg%20transform%3D%22translate(30%2C%2030)%22%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2250%22%20cy%3D%2250%22%20rx%3D%2240%22%20ry%3D%2222%22%20stroke%3D%22%2364748b%22%20stroke-width%3D%225%22%20stroke-dasharray%3D%226%204%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2250%22%20cy%3D%2250%22%20r%3D%2210%22%20fill%3D%22%2394a3b8%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "mindReading": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23ecfeff%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%2235%22%20fill%3D%22%2306b6d4%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M35%2050%20Q55%2030%2075%2050%20Q55%2070%2035%2050%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2250%22%20r%3D%228%22%20fill%3D%22%23fef08a%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2255%22%20y1%3D%2210%22%20x2%3D%2255%22%20y2%3D%222%22%20stroke%3D%22%23f59e0b%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2230%22%20y1%3D%2220%22%20x2%3D%2225%22%20y2%3D%2215%22%20stroke%3D%22%23f59e0b%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2280%22%20y1%3D%2220%22%20x2%3D%2285%22%20y2%3D%2215%22%20stroke%3D%22%23f59e0b%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "flying": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f0f9ff%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M15%2050%20Q55%2020%2095%2050%20Q55%2060%2015%2050%20Z%22%20fill%3D%22%2338bdf8%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M25%2048%20L45%2020%20L55%2048%22%20fill%3D%22%230284c7%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2275%22%20cy%3D%2240%22%20r%3D%2212%22%20fill%3D%22%23fed7aa%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "timeTravel": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23eef2ff%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%2242%22%20fill%3D%22%23fff%22%20stroke%3D%22%236366f1%22%20stroke-width%3D%226%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2255%22%20y1%3D%2255%22%20x2%3D%2255%22%20y2%3D%2228%22%20stroke%3D%22%231e1b4b%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cline%20x1%3D%2255%22%20y1%3D%2255%22%20x2%3D%2275%22%20y2%3D%2255%22%20stroke%3D%22%23f43f5e%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2255%22%20cy%3D%2255%22%20r%3D%224%22%20fill%3D%22%231e1b4b%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "invest": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f0fdf4%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cline%20x1%3D%2210%22%20y1%3D%2295%22%20x2%3D%2295%22%20y2%3D%2295%22%20stroke%3D%22%2394a3b8%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Cpolyline%20points%3D%2215%2C80%2040%2C55%2065%2C65%2095%2C20%22%20fill%3D%22none%22%20stroke%3D%22%2316a34a%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2295%2C12%2082%2C22%2098%2C28%22%20fill%3D%22%2316a34a%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E",
  "disappearWoods": "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20160%22%20width%3D%22160%22%20height%3D%22160%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20rx%3D%2216%22%20fill%3D%22%23f0fdf4%22%2F%3E%3Cg%20transform%3D%22translate(25%2C%2025)%22%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2235%2C70%2015%2C70%2030%2C40%2022%2C40%2035%2C20%2048%2C40%2040%2C40%2055%2C70%22%20fill%3D%22%2315803d%22%2F%3E%0A%20%20%20%20%3Cpolygon%20points%3D%2275%2C80%2055%2C80%2070%2C50%2062%2C50%2075%2C30%2088%2C50%2080%2C50%2095%2C80%22%20fill%3D%22%23166534%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2232%22%20y%3D%2270%22%20width%3D%226%22%20height%3D%2215%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2272%22%20y%3D%2280%22%20width%3D%226%22%20height%3D%2215%22%20fill%3D%22%2378350f%22%2F%3E%0A%20%20%3C%2Fg%3E%3C%2Fsvg%3E"
};

const QUESTIONS_BANK = [
  // ==================== FAMILY (15 questions) ====================
  {
    id: 'fam_01',
    category: 'Family',
    text: 'What is your comfort food when you are sad?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Fries', img: ICONS.fries },
      { t: 'Pizza', img: ICONS.pizza },
      { t: 'Chocolate', img: ICONS.chocolate },
      { t: 'Whatever is free', img: ICONS.freeFood },
      { t: 'Ice cream', img: ICONS.icecream },
      { t: 'Noodles', img: ICONS.noodles },
      { t: 'Home cooking', img: ICONS.homeCooking },
      { t: 'Biryani', img: ICONS.biryani }
    ]
  },
  {
    id: 'fam_02',
    category: 'Family',
    text: 'Does {name} prefer cats, dogs, or neither?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Cat', img: ICONS.petCat },
      { t: 'Neither', img: '' },
      { t: 'Dog', img: ICONS.petDog }
    ]
  },
  {
    id: 'fam_03',
    category: 'Family',
    text: 'What does {name} look forward to after retiring?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Volunteering', img: '' },
      { t: 'Travel', img: ICONS.travel },
      { t: 'Family time', img: '' },
      { t: 'Hobbies', img: ICONS.gaming }
    ]
  },
  {
    id: 'fam_04',
    category: 'Family',
    text: 'Is {name} veg or non-veg?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Non-veg', img: ICONS.biryani },
      { t: 'Eggetarian', img: '' },
      { t: 'Veg', img: ICONS.homeCooking }
    ]
  },
  {
    id: 'fam_05',
    category: 'Family',
    text: 'How often does {name} call their family/parents?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Every day', img: '' },
      { t: '2-3 times a week', img: '' },
      { t: 'Only on weekends', img: '' },
      { t: 'When they need something', img: '' }
    ]
  },
  {
    id: 'fam_06',
    category: 'Family',
    text: 'What family event does {name} enjoy most?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Festivals & Holidays', img: '' },
      { t: 'Birthday parties', img: ICONS.gift },
      { t: 'Wedding ceremonies', img: '' },
      { t: 'Quiet family dinners', img: ICONS.homeCooking }
    ]
  },
  {
    id: 'fam_07',
    category: 'Family',
    text: 'How does {name} react during a family drama or argument?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Gets popcorn and watches', img: ICONS.freeFood },
      { t: 'Acts as the peacemaker', img: '' },
      { t: 'Escapes to their room quietly', img: '' },
      { t: 'Takes control and lectures everyone', img: '' }
    ]
  },
  {
    id: 'fam_08',
    category: 'Family',
    text: 'What is {name}\'s signature morning routine at home?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Hot tea or coffee first thing', img: ICONS.coffee },
      { t: 'Hit snooze 5 times', img: '' },
      { t: 'Morning workout / walk', img: '' },
      { t: 'Check phone for 30 minutes', img: '' }
    ]
  },
  {
    id: 'fam_09',
    category: 'Family',
    text: 'Who is {name} most likely to pamper in the family?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Mom', img: '' },
      { t: 'The pet', img: ICONS.petDog },
      { t: 'Younger siblings', img: '' },
      { t: 'Themselves', img: ICONS.chocolate }
    ]
  },
  {
    id: 'fam_10',
    category: 'Family',
    text: 'What would {name} do if their sibling asked for a big favor?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Help immediately with no questions', img: '' },
      { t: 'Roast them first, then help', img: '' },
      { t: 'Ask what\'s in it for them', img: '' },
      { t: 'Tell them to ask parents instead', img: '' }
    ]
  },
  {
    id: 'fam_11',
    category: 'Family',
    text: 'What is {name}\'s go-to dessert at a family celebration?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Ice cream tub', img: ICONS.icecream },
      { t: 'Chocolate cake', img: ICONS.chocolate },
      { t: 'Traditional Indian sweets', img: '' },
      { t: 'Whatever is left on the table', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fam_12',
    category: 'Family',
    text: 'What chore does {name} secretly dread doing at home?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Washing the dishes', img: '' },
      { t: 'Folding laundry', img: '' },
      { t: 'Cleaning the room', img: '' },
      { t: 'Grocery shopping', img: '' }
    ]
  },
  {
    id: 'fam_13',
    category: 'Family',
    text: 'Where does {name} prefer spending Sunday afternoons?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cozy couch with a movie', img: ICONS.movie },
      { t: 'Sleeping till evening', img: '' },
      { t: 'Family outing / dining', img: ICONS.homeCooking },
      { t: 'Gaming with snacks', img: ICONS.gaming }
    ]
  },
  {
    id: 'fam_14',
    category: 'Family',
    text: 'How does {name} handle unexpected relatives visiting?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Excited and serves everyone snacks', img: ICONS.fries },
      { t: 'Polite smile while planning escape', img: '' },
      { t: 'Hides in bedroom pretending to work', img: '' },
      { t: 'Disappears outside before they ring bell', img: '' }
    ]
  },
  {
    id: 'fam_15',
    category: 'Family',
    text: 'What is {name}\'s favorite home relaxation spot?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Their bed with fluffy pillows', img: '' },
      { t: 'Balcony / terrace with breeze', img: '' },
      { t: 'Kitchen hunting for midnight snacks', img: ICONS.pizza },
      { t: 'Living room couch', img: '' }
    ]
  },

  // ==================== FRIENDS (15 questions) ====================
  {
    id: 'fri_01',
    category: 'Friends',
    text: 'What is the best way to spend a Friday night with {name}?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Movie / show marathon', img: ICONS.movie },
      { t: 'Multiplayer gaming', img: ICONS.gaming },
      { t: 'Late night drive & street food', img: ICONS.noodles },
      { t: 'Chill house party', img: ICONS.pizza }
    ]
  },
  {
    id: 'fri_02',
    category: 'Friends',
    text: 'Which cuisine does {name} crave most with friends?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Street food & chaat', img: ICONS.fries },
      { t: 'Chinese noodles', img: ICONS.noodles },
      { t: 'Hot cheesy pizza', img: ICONS.pizza },
      { t: 'Royal spicy biryani', img: ICONS.biryani }
    ]
  },
  {
    id: 'fri_03',
    category: 'Friends',
    text: 'What kind of friend is {name} in the group?',
    img: '',
    correct: 1,
    opts: [
      { t: 'The planner who organizes everything', img: '' },
      { t: 'The clown who makes everyone laugh', img: '' },
      { t: 'The mom friend who brings snacks', img: ICONS.chocolate },
      { t: 'The chill friend who just tags along', img: '' }
    ]
  },
  {
    id: 'fri_04',
    category: 'Friends',
    text: 'How quickly does {name} reply in the group chat?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Within 3 seconds flat', img: '' },
      { t: 'Replies in their head, sends 3 days later', img: '' },
      { t: 'Sends 10 memes instead of text', img: '' },
      { t: 'Only appears when food is involved', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fri_05',
    category: 'Friends',
    text: 'What is {name}\'s go-to excuse when canceling plans?',
    img: '',
    correct: 0,
    opts: [
      { t: '"Something urgent came up at home"', img: '' },
      { t: '"I\'m feeling too tired today"', img: '' },
      { t: 'Disappears and replies next morning', img: '' },
      { t: 'Honestly admits they want to stay in bed', img: '' }
    ]
  },
  {
    id: 'fri_06',
    category: 'Friends',
    text: 'If {name} got stranded on an island, who would they take?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Their smartest friend for survival', img: '' },
      { t: 'Their funniest friend for entertainment', img: '' },
      { t: 'A chef friend who knows how to cook', img: ICONS.homeCooking },
      { t: 'Their pet', img: ICONS.petDog }
    ]
  },
  {
    id: 'fri_07',
    category: 'Friends',
    text: 'What makes {name} laugh uncontrollably in public?',
    img: '',
    correct: 1,
    opts: [
      { t: 'A friend tripping or falling awkwardly', img: '' },
      { t: 'An inside joke no one else gets', img: '' },
      { t: 'Stupid relatable memes', img: '' },
      { t: 'Awkward eye contact in serious situations', img: '' }
    ]
  },
  {
    id: 'fri_08',
    category: 'Friends',
    text: 'What game does {name} get dangerously competitive at?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Uno / Monopoly', img: '' },
      { t: 'BGMI / Video games', img: ICONS.gaming },
      { t: 'Badminton / Sports', img: '' },
      { t: 'Antakshari / Music quiz', img: '' }
    ]
  },
  {
    id: 'fri_09',
    category: 'Friends',
    text: 'How does {name} celebrate their birthday with friends?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Midnight cake smash & chaos', img: ICONS.chocolate },
      { t: 'Dinner at their favorite restaurant', img: ICONS.biryani },
      { t: 'Road trip to scenic hills', img: ICONS.travel },
      { t: 'Turns off phone and relaxes', img: '' }
    ]
  },
  {
    id: 'fri_10',
    category: 'Friends',
    text: 'If you borrow clothes or a hoodie from {name}, will you return it?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Yes, washed and folded neatly', img: '' },
      { t: 'Only after 6 months and 5 reminders', img: '' },
      { t: 'Never, it belongs to you now', img: '' },
      { t: '{name} never lends clothes anyway', img: '' }
    ]
  },
  {
    id: 'fri_11',
    category: 'Friends',
    text: 'What is {name}\'s superpower in the friend group?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Finding the best food spots anywhere', img: ICONS.fries },
      { t: 'Giving elite life & relationship advice', img: '' },
      { t: 'Always having gossip before anyone else', img: '' },
      { t: 'Never paying for parking or entry fees', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fri_12',
    category: 'Friends',
    text: 'What always starts an argument between {name} and friends?',
    img: '',
    correct: 0,
    opts: [
      { t: '"Where should we eat today?"', img: ICONS.pizza },
      { t: 'Who owes who on Splitwise', img: '' },
      { t: 'Choosing which movie or song to play', img: ICONS.movie },
      { t: 'Showing up 45 minutes late', img: '' }
    ]
  },
  {
    id: 'fri_13',
    category: 'Friends',
    text: 'What would {name} do if a friend got stuck at 2 AM?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Hop in the car and come rescue them', img: ICONS.supercar },
      { t: 'Book them an Uber from bed', img: '' },
      { t: 'Sleep through the phone ringing', img: '' },
      { t: 'Laugh first, then help', img: '' }
    ]
  },
  {
    id: 'fri_14',
    category: 'Friends',
    text: 'What is {name}\'s signature drink when hanging out?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Chilled iced coffee / cold brew', img: ICONS.coffee },
      { t: 'Fizzy soda / energy drink', img: '' },
      { t: 'Fresh fruit juice / shake', img: '' },
      { t: 'Masala chai at a roadside stall', img: '' }
    ]
  },
  {
    id: 'fri_15',
    category: 'Friends',
    text: 'What trip does {name} always plan with friends that never happens?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Goa beach vacation', img: ICONS.beach },
      { t: 'Manali / Ladakh road trip', img: ICONS.disappearWoods },
      { t: 'International backpacking', img: ICONS.travel },
      { t: 'Camping under starry skies', img: ICONS.stargaze }
    ]
  },

  // ==================== TRUST (15 questions) ====================
  {
    id: 'tru_01',
    category: 'Trust',
    text: 'Can {name} keep a secret?',
    img: '',
    correct: 1,
    opts: [
      { t: 'No, spills it in 5 minutes', img: '' },
      { t: 'Yes, secret is locked forever', img: ICONS.lockSecret },
      { t: 'Only if you say "don\'t tell anyone"', img: '' }
    ]
  },
  {
    id: 'tru_02',
    category: 'Trust',
    text: 'What is the money habit of {name}?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Spender', img: ICONS.supercar },
      { t: 'Saver', img: ICONS.lockSecret },
      { t: 'Impulse buyer', img: ICONS.chocolate },
      { t: 'Investor', img: ICONS.invest }
    ]
  },
  {
    id: 'tru_03',
    category: 'Trust',
    text: 'Would {name} ever peek at your unlocked phone?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Definitely yes, full detective mode', img: '' },
      { t: 'Never, respects privacy completely', img: ICONS.lockSecret },
      { t: 'Only to change your wallpaper or playlist', img: ICONS.gaming }
    ]
  },
  {
    id: 'tru_04',
    category: 'Trust',
    text: 'If {name} found an envelope of cash on the street, what would they do?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Pocket it with zero hesitation', img: '' },
      { t: 'Try to find the owner or give to authorities', img: ICONS.invest },
      { t: 'Donate part of it and treat friends', img: ICONS.freeFood }
    ]
  },
  {
    id: 'tru_05',
    category: 'Trust',
    text: 'Who does {name} trust with their deepest secrets?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Their best friend', img: '' },
      { t: 'Their sibling / family', img: '' },
      { t: 'Their partner / crush', img: ICONS.heart },
      { t: 'Nobody, keeps everything inside', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'tru_06',
    category: 'Trust',
    text: 'What is an absolute friendship dealbreaker for {name}?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Talking behind their back', img: '' },
      { t: 'Flaking on plans last minute repeatedly', img: '' },
      { t: 'Lying about serious things', img: ICONS.lockSecret },
      { t: 'Stealing food without asking', img: ICONS.fries }
    ]
  },
  {
    id: 'tru_07',
    category: 'Trust',
    text: 'Would {name} defend you if someone talked bad behind your back?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Yes, fiercely shuts them down', img: '' },
      { t: 'Listens quietly then warns you later', img: '' },
      { t: 'Stays neutral and minds their business', img: '' }
    ]
  },
  {
    id: 'tru_08',
    category: 'Trust',
    text: 'What does {name} value most in a person?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Honesty & loyalty', img: ICONS.lockSecret },
      { t: 'Sense of humor & energy', img: '' },
      { t: 'Ambition & hard work', img: ICONS.invest },
      { t: 'Kindness & empathy', img: ICONS.heart }
    ]
  },
  {
    id: 'tru_09',
    category: 'Trust',
    text: 'Has {name} ever forgiven someone who broke their trust?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Yes, but never forgets', img: '' },
      { t: 'Gives second chances easily', img: '' },
      { t: 'Once trust is broken, you are deleted forever', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'tru_10',
    category: 'Trust',
    text: 'If {name} promises to do something by tomorrow, what happens?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Done on time without fail', img: ICONS.invest },
      { t: 'Done at 11:59 PM in a panic', img: '' },
      { t: 'Forgets completely until reminded', img: '' },
      { t: 'Asks for an extension with puppy eyes', img: '' }
    ]
  },
  {
    id: 'tru_11',
    category: 'Trust',
    text: 'Can {name} be trusted to plan a surprise party?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Yes, executes it like a military mission', img: ICONS.gift },
      { t: 'No, accidentally gives it away beforehand', img: '' },
      { t: 'Plans the cake, forgets the guests', img: ICONS.chocolate }
    ]
  },
  {
    id: 'tru_12',
    category: 'Trust',
    text: 'How easily does {name} open up to new acquaintances?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Overshares their life story on day one', img: '' },
      { t: 'Friendly on surface, guarded inside', img: ICONS.lockSecret },
      { t: 'Takes months to truly trust someone', img: '' }
    ]
  },
  {
    id: 'tru_13',
    category: 'Trust',
    text: 'If {name} borrows your car or bike, how does it return?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cleaned and tank fully refueled', img: ICONS.supercar },
      { t: 'Exactly how it was given', img: '' },
      { t: 'Empty fuel tank with apologies', img: '' }
    ]
  },
  {
    id: 'tru_14',
    category: 'Trust',
    text: 'Who would {name} trust with their phone passcode?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Only their partner', img: ICONS.heart },
      { t: 'Their best friend & parents', img: '' },
      { t: 'Literally nobody on Earth', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'tru_15',
    category: 'Trust',
    text: 'What secret about {name} would surprise people most?',
    img: '',
    correct: 1,
    opts: [
      { t: 'They are actually a closet romantic', img: ICONS.heart },
      { t: 'They overthink every single text message', img: '' },
      { t: 'They cry watching animated movies', img: ICONS.movie }
    ]
  },

  // ==================== COUPLES (15 questions) ====================
  {
    id: 'cou_01',
    category: 'Couples',
    text: 'Love marriage or arranged: what would {name} pick?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Love marriage', img: ICONS.heart },
      { t: 'Arranged', img: '' },
      { t: 'Love-cum-arranged', img: ICONS.candlelight },
      { t: 'Not marrying', img: '' }
    ]
  },
  {
    id: 'cou_02',
    category: 'Couples',
    text: 'Which relationship status fits {name} right now?',
    img: '',
    correct: 3,
    opts: [
      { t: 'It\'s complicated', img: '' },
      { t: 'Married', img: ICONS.candlelight },
      { t: 'Single & loving it', img: '' },
      { t: 'Committed', img: ICONS.heart },
      { t: 'Ready to mingle', img: '' }
    ]
  },
  {
    id: 'cou_03',
    category: 'Couples',
    text: 'What is {name}\'s dream first date idea?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Romantic candlelight dinner', img: ICONS.candlelight },
      { t: 'Sunset walk by the beach', img: ICONS.beach },
      { t: 'Cozy coffee shop & bookstore', img: ICONS.coffee },
      { t: 'Rooftop stargazing & music', img: ICONS.stargaze }
    ]
  },
  {
    id: 'cou_04',
    category: 'Couples',
    text: 'What is {name}\'s primary love language?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Words of affirmation & compliments', img: '' },
      { t: 'Quality time & undivided attention', img: ICONS.heart },
      { t: 'Thoughtful surprise gifts', img: ICONS.gift },
      { t: 'Acts of service & cooking food', img: ICONS.homeCooking }
    ]
  },
  {
    id: 'cou_05',
    category: 'Couples',
    text: 'How does {name} handle relationship disagreements?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Talks it out calmly over food', img: ICONS.pizza },
      { t: 'Takes a breather first, resolves later', img: '' },
      { t: 'Silent treatment until other apologizes', img: '' },
      { t: 'Sends a paragraph of emojis and memes', img: '' }
    ]
  },
  {
    id: 'cou_06',
    category: 'Couples',
    text: 'What romantic gesture makes {name}\'s heart melt?',
    img: '',
    correct: 1,
    opts: [
      { t: 'A handwritten letter / sweet note', img: ICONS.books },
      { t: 'Surprise food delivery of their cravings', img: ICONS.chocolate },
      { t: 'Remembering tiny details they mentioned', img: ICONS.heart },
      { t: 'Forehead kisses and long hugs', img: '' }
    ]
  },
  {
    id: 'cou_07',
    category: 'Couples',
    text: 'Does {name} believe in love at first sight?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Yes, 100% fairy tale believer', img: ICONS.heart },
      { t: 'Attraction yes, love takes time', img: ICONS.candlelight },
      { t: 'No, purely logical about dating', img: '' }
    ]
  },
  {
    id: 'cou_08',
    category: 'Couples',
    text: 'What gift would leave {name} speechless from a partner?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Surprise weekend getaway tickets', img: ICONS.travel },
      { t: 'Custom personalized photo album', img: ICONS.books },
      { t: 'Latest luxury gadget / console', img: ICONS.gaming },
      { t: 'Expensive jewelry or watch', img: ICONS.gift }
    ]
  },
  {
    id: 'cou_09',
    category: 'Couples',
    text: 'Where is {name}\'s ultimate dream honeymoon destination?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Tropical Maldives overwater villa', img: ICONS.beach },
      { t: 'Swiss Alps snow cabin', img: ICONS.disappearWoods },
      { t: 'Paris romantic street cafes', img: ICONS.coffee },
      { t: 'Tokyo neon nightlife adventure', img: ICONS.noodles }
    ]
  },
  {
    id: 'cou_10',
    category: 'Couples',
    text: 'Is {name} jealous or chill in a relationship?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Super chill & secure', img: '' },
      { t: 'Secretly jealous but plays it cool', img: ICONS.heart },
      { t: 'Fiercely protective', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'cou_11',
    category: 'Couples',
    text: 'What couple activity would {name} enjoy most?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cooking a new recipe together', img: ICONS.pizza },
      { t: 'Binge-watching an entire web series', img: ICONS.movie },
      { t: 'Gym or sports partner', img: '' },
      { t: 'Road trip singing loud songs', img: ICONS.supercar }
    ]
  },
  {
    id: 'cou_12',
    category: 'Couples',
    text: 'How does {name} cheer up their partner when sad?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Brings chocolate & warm food', img: ICONS.chocolate },
      { t: 'Listens patiently and cuddles', img: ICONS.heart },
      { t: 'Takes them out for a distraction drive', img: ICONS.supercar },
      { t: 'Acts silly and cracks dumb jokes', img: '' }
    ]
  },
  {
    id: 'cou_13',
    category: 'Couples',
    text: 'Who usually says "sorry" first after a small spat?',
    img: '',
    correct: 0,
    opts: [
      { t: '{name} apologizes first to keep peace', img: ICONS.heart },
      { t: 'The partner has to apologize', img: '' },
      { t: 'Both act like nothing happened and eat', img: ICONS.fries }
    ]
  },
  {
    id: 'cou_14',
    category: 'Couples',
    text: 'What is {name}\'s favorite romantic movie vibe?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cheesy feel-good Rom-Com', img: ICONS.movie },
      { t: 'Emotional tearjerker drama', img: '' },
      { t: 'Classic timeless romance', img: ICONS.candlelight },
      { t: 'Action movie with a romantic subplot', img: '' }
    ]
  },
  {
    id: 'cou_15',
    category: 'Couples',
    text: 'What song genre sets the mood for {name} on date night?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Acoustic / Indie Pop', img: ICONS.candlelight },
      { t: 'Bollywood romantic melodies', img: ICONS.heart },
      { t: 'R&B / Soul ballads', img: '' },
      { t: 'Upbeat party hits', img: '' }
    ]
  },

  // ==================== FUN (15 questions) ====================
  {
    id: 'fun_01',
    category: 'Fun',
    text: 'What would {name} do first if they won 10 million dollars?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Buy luxury mansion', img: ICONS.mansion },
      { t: 'Travel the world in first class', img: ICONS.travel },
      { t: 'Invest in stocks & crypto', img: ICONS.invest },
      { t: 'Buy crazy supercars', img: ICONS.supercar }
    ]
  },
  {
    id: 'fun_02',
    category: 'Fun',
    text: 'Which superpower would {name} choose without hesitation?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Instant Teleportation', img: ICONS.teleport },
      { t: 'Complete Invisibility', img: ICONS.invisibility },
      { t: 'Mind Reading', img: ICONS.mindReading },
      { t: 'Flying across skies', img: ICONS.flying }
    ]
  },
  {
    id: 'fun_03',
    category: 'Fun',
    text: 'If {name} was stranded in a zombie apocalypse, how long would they survive?',
    img: '',
    correct: 1,
    opts: [
      { t: 'First to die in the opening scene', img: '' },
      { t: 'Leads the survivor squad like a boss', img: ICONS.gaming },
      { t: 'Hides in a bunker full of snacks', img: ICONS.pizza },
      { t: 'Befriends the zombies somehow', img: '' }
    ]
  },
  {
    id: 'fun_04',
    category: 'Fun',
    text: 'What is {name}\'s guilty pleasure midnight snack?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Instant Maggi / Ramen', img: ICONS.noodles },
      { t: 'Cold leftover pizza', img: ICONS.pizza },
      { t: 'Scoop of ice cream straight from tub', img: ICONS.icecream },
      { t: 'Potato chips / nachos', img: ICONS.fries }
    ]
  },
  {
    id: 'fun_05',
    category: 'Fun',
    text: 'What kind of driver is {name} on an open highway?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Fast & Furious speed demon', img: ICONS.supercar },
      { t: 'Careful cruiser following every rule', img: '' },
      { t: 'DJ driver singing loudly with windows down', img: '' },
      { t: 'Nervous driver panicking at every turn', img: '' }
    ]
  },
  {
    id: 'fun_06',
    category: 'Fun',
    text: 'What would {name}\'s autobiography title be?',
    img: '',
    correct: 1,
    opts: [
      { t: '"I\'m Tired: The True Story"', img: '' },
      { t: '"Late, Hungry, and Confused"', img: ICONS.fries },
      { t: '"Accidentally Successful"', img: ICONS.invest },
      { t: '"How Did I Survive This Long?"', img: '' }
    ]
  },
  {
    id: 'fun_07',
    category: 'Fun',
    text: 'How does {name} react when watching a horror movie jump scare?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Stone cold face, doesn\'t flinch', img: '' },
      { t: 'Screams loud and throws the popcorn', img: ICONS.movie },
      { t: 'Hides behind fingers the entire movie', img: '' },
      { t: 'Laughs because the monster looks fake', img: '' }
    ]
  },
  {
    id: 'fun_08',
    category: 'Fun',
    text: 'What would {name} do if they woke up with alien tentacles?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Use them to reach the TV remote from bed', img: ICONS.gaming },
      { t: 'Panic and call their mom crying', img: '' },
      { t: 'Post a TikTok and go viral', img: '' },
      { t: 'Become a masked superhero', img: '' }
    ]
  },
  {
    id: 'fun_09',
    category: 'Fun',
    text: 'What would {name} do if they suddenly had a time machine?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Travel to ancient dinosaurs era', img: '' },
      { t: 'Go to the future to see flying cars', img: ICONS.timeTravel },
      { t: 'Go back and undo embarrassing moments', img: '' },
      { t: 'Invest in Bitcoin in 2010', img: ICONS.invest }
    ]
  },
  {
    id: 'fun_10',
    category: 'Fun',
    text: 'If {name} got dared to do karaoke, what happens?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Grabs mic, screams lyrics with pure passion', img: '' },
      { t: 'Requires 3 drinks first before touching mic', img: '' },
      { t: 'Hides in bathroom until karaoke ends', img: '' },
      { t: 'Sings surprisingly like an angel', img: '' }
    ]
  },
  {
    id: 'fun_11',
    category: 'Fun',
    text: 'What animal matches {name}\'s spirit most?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Lazy cozy Panda', img: '' },
      { t: 'Energetic loyal Golden Retriever', img: ICONS.petDog },
      { t: 'Sassy independent Cat', img: ICONS.petCat },
      { t: 'Night owl staying up till 4 AM', img: ICONS.stargaze }
    ]
  },
  {
    id: 'fun_12',
    category: 'Fun',
    text: 'How does {name} handle eating super spicy food?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Eats without breaking a sweat', img: ICONS.biryani },
      { t: 'Tears streaming, glugging a gallon of milk', img: ICONS.icecream },
      { t: 'Refuses to touch anything spicy', img: '' },
      { t: 'Claims it\'s not spicy while visibly suffering', img: '' }
    ]
  },
  {
    id: 'fun_13',
    category: 'Fun',
    text: 'What is {name}\'s online shopping habit?',
    img: '',
    correct: 0,
    opts: [
      { t: '50 items in cart, never actually buys', img: '' },
      { t: 'Buys random 2 AM gadgets they don\'t need', img: ICONS.gift },
      { t: 'Checks reviews on 10 different sites first', img: '' },
      { t: 'Only buys when there is a 70% off sale', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fun_14',
    category: 'Fun',
    text: 'If {name} could vanish from society for a month, where would they go?',
    img: '',
    correct: 0,
    opts: [
      { t: 'A secluded cabin deep in the mountains', img: ICONS.disappearWoods },
      { t: 'A private beach island with no Wi-Fi', img: ICONS.beach },
      { t: 'A bustling luxury city hotel suite', img: ICONS.mansion },
      { t: 'Stay at home with door locked', img: ICONS.gaming }
    ]
  },
  {
    id: 'fun_15',
    category: 'Fun',
    text: 'What is {name}\'s most unhinged talent?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Can binge an entire 10-season show in 3 days', img: ICONS.movie },
      { t: 'Can remember lyrics to songs from 10 years ago', img: '' },
      { t: 'Can sleep in any position anywhere', img: '' },
      { t: 'Can accurately guess the bill total before receipt', img: ICONS.invest }
    ]
  }
];

module.exports = { QUESTIONS_BANK, ICONS };

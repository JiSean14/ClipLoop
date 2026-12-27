export const BatteryState={CHARGING:2,FULL:3};export const usePowerState=()=>({batteryLevel:location.search.includes('low')?0.1:0.8,batteryState:1});

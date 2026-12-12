export type EventType="page_view"|"click";
export type DeviceInfo={kind:"mobile"|"tablet"|"desktop";model:string;os:string;browser:string};
export type ClientEvent={id:string;type:EventType;visitorId:string;sessionId:string;path:string;referrer:string;label:string;target:string;occurredAt:string;viewport:string;model?:string};
export type AnalyticsEvent=Omit<ClientEvent,"id"|"model">&{_id:string;createdAt:Date;expiresAt:Date;ip:string;ipSource:string;device:DeviceInfo;userAgent:string};
export type LogRecord=Omit<AnalyticsEvent,"createdAt"|"expiresAt">&{createdAt:string;expiresAt:string};
export type LogResult={records:LogRecord[];total:number;page:number;pages:number;pageSize:number;summary:{pageViews:number;clicks:number;visitors:number;ips:number};actions:{label:string;path:string;count:number}[]};

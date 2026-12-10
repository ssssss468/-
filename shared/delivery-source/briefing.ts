import { z } from 'zod';
export const briefingFile=z.object({name:z.string().min(1).max(255),url:z.string().url().refine(v=>/^https:\/\//.test(v)),filePath:z.string().min(1).max(2000)}).strict();
export const briefingState=z.object({appointmentAt:z.string().nullable().default(null),checkin:z.object({at:z.string(),longitude:z.number(),latitude:z.number(),staffId:z.string(),userId:z.string()}).nullable().default(null),files:z.array(briefingFile).max(30).default([]),submittedAt:z.string().nullable().default(null),submittedBy:z.string().nullable().default(null),signature:z.object({file:briefingFile,signedAt:z.string(),staffId:z.string(),userId:z.string(),revision:z.number()}).nullable().default(null)}).strict();
export type BriefingState=z.infer<typeof briefingState>;
export const briefingCommand=z.discriminatedUnion('action',[
 z.object({action:z.literal('appointment'),revision:z.number().int().nonnegative(),appointmentAt:z.iso.datetime({offset:true})}).strict(),
 z.object({action:z.literal('checkin'),revision:z.number().int().nonnegative(),longitude:z.number().min(-180).max(180),latitude:z.number().min(-90).max(90)}).strict(),
 z.object({action:z.enum(['save','submit']),revision:z.number().int().nonnegative(),files:z.array(briefingFile).max(30)}).strict(),
 z.object({action:z.literal('confirm'),revision:z.number().int().nonnegative(),file:briefingFile}).strict()
]);
export interface BriefingDocument{ticketId:string;revision:number;state:BriefingState;canTrain:boolean;canEdit?:boolean;canConfirm:boolean;canConstruct:boolean;actorStaffId:string|null;trainerStaffId:string|null;workerStaffId:string|null;}

export interface Entry { file: string; text: string; hash: string }
export function entries(): Entry[]
export function toReview(): Entry[]

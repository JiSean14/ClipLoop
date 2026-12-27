export const Paths={document:'d',cache:'c',get availableDiskSpace(){return location.search.includes('full')?1e8:9e10}};
export class Directory{constructor(){this.exists=true}list(){return[]}create(){}delete(){}}
export class File{constructor(a,b){this.name=b??'x';this.uri='/v/'+this.name;this.exists=true;this.size=118e6}delete(){}async copy(){}}

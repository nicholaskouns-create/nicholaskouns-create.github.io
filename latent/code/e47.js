const R=[-2,-1,0,1,2], S=R.flatMap(a=>R.flatMap(b=>R.map(c=>a+b+c)));
const w=m=>S.filter(s=>s===m).length;
console.log([0,1,2,3,4,5,6].filter(J=>(J*(J+1)-18)**2===144).reduce((d,J)=>d+(2*J+1)*(w(J)-w(J+1)),0));

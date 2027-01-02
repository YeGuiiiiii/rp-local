;(()=>{const module={exports:{}},exports=module.exports;/*! MIT License

Copyright (c) 2023 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
!function(f){typeof module!='undefined'&&typeof exports=='object'?module.exports=f():typeof define!='undefined'&&define.amd?define(f):(typeof self!='undefined'?self:this).fflate=f()}(function(){var _e={};"use strict";var t=(typeof module!='undefined'&&typeof exports=='object'?function(_f){"use strict";var e,t=";var __w=require('worker_threads');__w.parentPort.on('message',function(m){onmessage({data:m})}),postMessage=function(m,t){__w.parentPort.postMessage(m,t)},close=process.exit;self=global";try{e=require("worker_threads").Worker}catch(e){}exports.default=e?function(r,n,o,a,s){var u=!1,i=new e(r+t,{eval:!0}).on("error",(function(e){return s(e,null)})).on("message",(function(e){return s(null,e)})).on("exit",(function(e){e&&!u&&s(Error("exited with code "+e),null)}));return i.postMessage(o,a),i.terminate=function(){return u=!0,e.prototype.terminate.call(i)},i}:function(e,t,r,n,o){setImmediate((function(){return o(Error("async operations unsupported - update to Node 12+ (or Node 10-11 with the --experimental-worker CLI flag)"),null)}));var a=function(){};return{terminate:a,postMessage:a}};return _f}:function(_f){"use strict";var e={};_f.default=function(r,t,s,a,n){var o=new Worker(e[t]||(e[t]=URL.createObjectURL(new Blob([r+';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})'],{type:"text/javascript"}))));return o.onmessage=function(e){var r=e.data,t=r.$e$;if(t){var s=Error(t[0]);s.code=t[1],s.stack=t[2],n(s,null)}else n(null,r)},o.postMessage(s,a),o};return _f})({}),n=Uint8Array,r=Uint16Array,e=Int32Array,i=new n([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),o=new n([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),s=new n([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),a=function(t,n){for(var i=new r(31),o=0;o<31;++o)i[o]=n+=1<<t[o-1];var s=new e(i[30]);for(o=1;o<30;++o)for(var a=i[o];a<i[o+1];++a)s[a]=a-i[o]<<5|o;return{b:i,r:s}},u=a(i,2),h=u.b,f=u.r;h[28]=258,f[258]=28;for(var l=a(o,0),c=l.b,p=l.r,v=new r(32768),d=0;d<32768;++d){var g=(43690&d)>>1|(21845&d)<<1;v[d]=((65280&(g=(61680&(g=(52428&g)>>2|(13107&g)<<2))>>4|(3855&g)<<4))>>8|(255&g)<<8)>>1}var y=function(t,n,e){for(var i=t.length,o=0,s=new r(n);o<i;++o)t[o]&&++s[t[o]-1];var a,u=new r(n);for(o=1;o<n;++o)u[o]=u[o-1]+s[o-1]<<1;if(e){a=new r(1<<n);var h=15-n;for(o=0;o<i;++o)if(t[o])for(var f=o<<4|t[o],l=n-t[o],c=u[t[o]-1]++<<l,p=c|(1<<l)-1;c<=p;++c)a[v[c]>>h]=f}else for(a=new r(i),o=0;o<i;++o)t[o]&&(a[o]=v[u[t[o]-1]++]>>15-t[o]);return a},m=new n(288);for(d=0;d<144;++d)m[d]=8;for(d=144;d<256;++d)m[d]=9;for(d=256;d<280;++d)m[d]=7;for(d=280;d<288;++d)m[d]=8;var b=new n(32);for(d=0;d<32;++d)b[d]=5;var w=y(m,9,0),x=y(m,9,1),z=y(b,5,0),k=y(b,5,1),M=function(t){for(var n=t[0],r=1;r<t.length;++r)t[r]>n&&(n=t[r]);return n},S=function(t,n,r){var e=n/8|0;return(t[e]|t[e+1]<<8)>>(7&n)&r},A=function(t,n){var r=n/8|0;return(t[r]|t[r+1]<<8|t[r+2]<<16)>>(7&n)},T=function(t){return(t+7)/8|0},D=function(t,r,e){return(null==r||r<0)&&(r=0),(null==e||e>t.length)&&(e=t.length),new n(t.subarray(r,e))};_e.FlateErrorCode={UnexpectedEOF:0,InvalidBlockType:1,InvalidLengthLiteral:2,InvalidDistance:3,StreamFinished:4,NoStreamHandler:5,InvalidHeader:6,NoCallback:7,InvalidUTF8:8,ExtraFieldTooLong:9,InvalidDate:10,FilenameTooLong:11,StreamFinishing:12,InvalidZipData:13,UnknownCompressionMethod:14};var C=["unexpected EOF","invalid block type","invalid length/literal","invalid distance","stream finished","no stream handler",,"no callback","invalid UTF-8 data","extra field too long","date not in range 1980-2099","filename too long","stream finishing","invalid zip data"],I=function(t,n,r){var e=Error(n||C[t]);if(e.code=t,Error.captureStackTrace&&Error.captureStackTrace(e,I),!r)throw e;return e},U=function(t,r,e,a){var u=t.length,f=a?a.length:0;if(!u||r.f&&!r.l)return e||new n(0);var l=!e,p=l||2!=r.i,v=r.i;l&&(e=new n(3*u));var d=function(t){var r=e.length;if(t>r){var i=new n(Math.max(2*r,t));i.set(e),e=i}},g=r.f||0,m=r.p||0,b=r.b||0,w=r.l,z=r.d,C=r.m,U=r.n,F=8*u;do{if(!w){g=S(t,m,1);var E=S(t,m+1,3);if(m+=3,!E){var Z=t[(J=T(m)+4)-4]|t[J-3]<<8,q=J+Z;if(q>u){v&&I(0);break}p&&d(b+Z),e.set(t.subarray(J,q),b),r.b=b+=Z,r.p=m=8*q,r.f=g;continue}if(1==E)w=x,z=k,C=9,U=5;else if(2==E){var O=S(t,m,31)+257,G=S(t,m+10,15)+4,L=O+S(t,m+5,31)+1;m+=14;for(var H=new n(L),j=new n(19),N=0;N<G;++N)j[s[N]]=S(t,m+3*N,7);m+=3*G;var P=M(j),B=(1<<P)-1,Y=y(j,P,1);for(N=0;N<L;){var J,K=Y[S(t,m,B)];if(m+=15&K,(J=K>>4)<16)H[N++]=J;else{var Q=0,R=0;for(16==J?(R=3+S(t,m,3),m+=2,Q=H[N-1]):17==J?(R=3+S(t,m,7),m+=3):18==J&&(R=11+S(t,m,127),m+=7);R--;)H[N++]=Q}}var V=H.subarray(0,O),W=H.subarray(O);C=M(V),U=M(W),w=y(V,C,1),z=y(W,U,1)}else I(1);if(m>F){v&&I(0);break}}p&&d(b+131072);for(var X=(1<<C)-1,$=(1<<U)-1,_=m;;_=m){var tt=(Q=w[A(t,m)&X])>>4;if((m+=15&Q)>F){v&&I(0);break}if(Q||I(2),tt<256)e[b++]=tt;else{if(256==tt){_=m,w=null;break}var nt=tt-254;tt>264&&(nt=S(t,m,(1<<(it=i[N=tt-257]))-1)+h[N],m+=it);var rt=z[A(t,m)&$],et=rt>>4;if(rt||I(3),m+=15&rt,W=c[et],et>3){var it=o[et];W+=A(t,m)&(1<<it)-1,m+=it}if(m>F){v&&I(0);break}p&&d(b+131072);var ot=b+nt;if(b<W){var st=f-W,at=Math.min(W,ot);for(st+b<0&&I(3);b<at;++b)e[b]=a[st+b]}for(;b<ot;++b)e[b]=e[b-W]}}r.l=w,r.p=_,r.b=b,r.f=g,w&&(g=1,r.m=C,r.d=z,r.n=U)}while(!g);return b!=e.length&&l?D(e,0,b):e.subarray(0,b)},F=function(t,n,r){var e=n/8|0;t[e]|=r<<=7&n,t[e+1]|=r>>8},E=function(t,n,r){var e=n/8|0;t[e]|=r<<=7&n,t[e+1]|=r>>8,t[e+2]|=r>>16},Z=function(t,e){for(var i=[],o=0;o<t.length;++o)t[o]&&i.push({s:o,f:t[o]});var s=i.length,a=i.slice();if(!s)return{t:N,l:0};if(1==s){var u=new n(i[0].s+1);return u[i[0].s]=1,{t:u,l:1}}i.sort((function(t,n){return t.f-n.f})),i.push({s:-1,f:25001});var h=i[0],f=i[1],l=0,c=1,p=2;for(i[0]={s:-1,f:h.f+f.f,l:h,r:f};c!=s-1;)h=i[i[l].f<i[p].f?l++:p++],f=i[l!=c&&i[l].f<i[p].f?l++:p++],i[c++]={s:-1,f:h.f+f.f,l:h,r:f};var v=a[0].s;for(o=1;o<s;++o)a[o].s>v&&(v=a[o].s);var d=new r(v+1),g=q(i[c-1],d,0);if(g>e){o=0;var y=0,m=g-e,b=1<<m;for(a.sort((function(t,n){return d[n.s]-d[t.s]||t.f-n.f}));o<s;++o){var w=a[o].s;if(!(d[w]>e))break;y+=b-(1<<g-d[w]),d[w]=e}for(y>>=m;y>0;){var x=a[o].s;d[x]<e?y-=1<<e-d[x]++-1:++o}for(;o>=0&&y;--o){var z=a[o].s;d[z]==e&&(--d[z],++y)}g=e}return{t:new n(d),l:g}},q=function(t,n,r){return-1==t.s?Math.max(q(t.l,n,r+1),q(t.r,n,r+1)):n[t.s]=r},O=function(t){for(var n=t.length;n&&!t[--n];);for(var e=new r(++n),i=0,o=t[0],s=1,a=function(t){e[i++]=t},u=1;u<=n;++u)if(t[u]==o&&u!=n)++s;else{if(!o&&s>2){for(;s>138;s-=138)a(32754);s>2&&(a(s>10?s-11<<5|28690:s-3<<5|12305),s=0)}else if(s>3){for(a(o),--s;s>6;s-=6)a(8304);s>2&&(a(s-3<<5|8208),s=0)}for(;s--;)a(o);s=1,o=t[u]}return{c:e.subarray(0,i),n:n}},G=function(t,n){for(var r=0,e=0;e<n.length;++e)r+=t[e]*n[e];return r},L=function(t,n,r){var e=r.length,i=T(n+2);t[i]=255&e,t[i+1]=e>>8,t[i+2]=255^t[i],t[i+3]=255^t[i+1];for(var o=0;o<e;++o)t[i+o+4]=r[o];return 8*(i+4+e)},H=function(t,n,e,a,u,h,f,l,c,p,v){F(n,v++,e),++u[256];for(var d=Z(u,15),g=d.t,x=d.l,k=Z(h,15),M=k.t,S=k.l,A=O(g),T=A.c,D=A.n,C=O(M),I=C.c,U=C.n,q=new r(19),H=0;H<T.length;++H)++q[31&T[H]];for(H=0;H<I.length;++H)++q[31&I[H]];for(var j=Z(q,7),N=j.t,P=j.l,B=19;B>4&&!N[s[B-1]];--B);var Y,J,K,Q,R=p+5<<3,V=G(u,m)+G(h,b)+f,W=G(u,g)+G(h,M)+f+14+3*B+G(q,N)+2*q[16]+3*q[17]+7*q[18];if(c>=0&&R<=V&&R<=W)return L(n,v,t.subarray(c,c+p));if(F(n,v,1+(W<V)),v+=2,W<V){Y=y(g,x,0),J=g,K=y(M,S,0),Q=M;var X=y(N,P,0);for(F(n,v,D-257),F(n,v+5,U-1),F(n,v+10,B-4),v+=14,H=0;H<B;++H)F(n,v+3*H,N[s[H]]);v+=3*B;for(var $=[T,I],_=0;_<2;++_){var tt=$[_];for(H=0;H<tt.length;++H)F(n,v,X[rt=31&tt[H]]),v+=N[rt],rt>15&&(F(n,v,tt[H]>>5&127),v+=tt[H]>>12)}}else Y=w,J=m,K=z,Q=b;for(H=0;H<l;++H){var nt=a[H];if(nt>255){var rt;E(n,v,Y[257+(rt=nt>>18&31)]),v+=J[rt+257],rt>7&&(F(n,v,nt>>23&31),v+=i[rt]);var et=31&nt;E(n,v,K[et]),v+=Q[et],et>3&&(E(n,v,nt>>5&8191),v+=o[et])}else E(n,v,Y[nt]),v+=J[nt]}return E(n,v,Y[256]),v+J[256]},j=new e([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),N=new n(0),P=function(t,s,a,u,h,l){var c=l.z||t.length,v=new n(u+c+5*(1+Math.ceil(c/7e3))+h),d=v.subarray(u,v.length-h),g=l.l,y=7&(l.r||0);if(s){y&&(d[0]=l.r>>3);for(var m=j[s-1],b=m>>13,w=8191&m,x=(1<<a)-1,z=l.p||new r(32768),k=l.h||new r(x+1),M=Math.ceil(a/3),S=2*M,A=function(n){return(t[n]^t[n+1]<<M^t[n+2]<<S)&x},C=new e(25e3),I=new r(288),U=new r(32),F=0,E=0,Z=l.i||0,q=0,O=l.w||0,G=0;Z+2<c;++Z){var N=A(Z),P=32767&Z,B=k[N];if(z[P]=B,k[N]=P,O<=Z){var Y=c-Z;if((F>7e3||q>24576)&&(Y>423||!g)){y=H(t,d,0,C,I,U,E,q,G,Z-G,y),q=F=E=0,G=Z;for(var J=0;J<286;++J)I[J]=0;for(J=0;J<30;++J)U[J]=0}var K=2,Q=0,R=w,V=P-B&32767;if(Y>2&&N==A(Z-V))for(var W=Math.min(b,Y)-1,X=Math.min(32767,Z),$=Math.min(258,Y);V<=X&&--R&&P!=B;){if(t[Z+K]==t[Z+K-V]){for(var _=0;_<$&&t[Z+_]==t[Z+_-V];++_);if(_>K){if(K=_,Q=V,_>W)break;var tt=Math.min(V,_-2),nt=0;for(J=0;J<tt;++J){var rt=Z-V+J&32767,et=rt-z[rt]&32767;et>nt&&(nt=et,B=rt)}}}V+=(P=B)-(B=z[P])&32767}if(Q){C[q++]=268435456|f[K]<<18|p[Q];var it=31&f[K],ot=31&p[Q];E+=i[it]+o[ot],++I[257+it],++U[ot],O=Z+K,++F}else C[q++]=t[Z],++I[t[Z]]}}for(Z=Math.max(Z,O);Z<c;++Z)C[q++]=t[Z],++I[t[Z]];y=H(t,d,g,C,I,U,E,q,G,Z-G,y),g||(l.r=7&y|d[y/8|0]<<3,y-=7,l.h=k,l.p=z,l.i=Z,l.w=O)}else{for(Z=l.w||0;Z<c+g;Z+=65535){var st=Z+65535;st>=c&&(d[y/8|0]=g,st=c),y=L(d,y+1,t.subarray(Z,st))}l.i=c}return D(v,0,u+T(y)+h)},B=function(){for(var t=new Int32Array(256),n=0;n<256;++n){for(var r=n,e=9;--e;)r=(1&r&&-306674912)^r>>>1;t[n]=r}return t}(),Y=function(){var t=-1;return{p:function(n){for(var r=t,e=0;e<n.length;++e)r=B[255&r^n[e]]^r>>>8;t=r},d:function(){return~t}}},J=function(){var t=1,n=0;return{p:function(r){for(var e=t,i=n,o=0|r.length,s=0;s!=o;){for(var a=Math.min(s+2655,o);s<a;++s)i+=e+=r[s];e=(65535&e)+15*(e>>16),i=(65535&i)+15*(i>>16)}t=e,n=i},d:function(){return(255&(t%=65521))<<24|(65280&t)<<8|(255&(n%=65521))<<8|n>>8}}},K=function(t,r,e,i,o){if(!o&&(o={l:1},r.dictionary)){var s=r.dictionary.subarray(-32768),a=new n(s.length+t.length);a.set(s),a.set(t,s.length),t=a,o.w=s.length}return P(t,null==r.level?6:r.level,null==r.mem?o.l?Math.ceil(1.5*Math.max(8,Math.min(13,Math.log(t.length)))):20:12+r.mem,e,i,o)},Q=function(t,n){var r={};for(var e in t)r[e]=t[e];for(var e in n)r[e]=n[e];return r},R=function(t,n,r){for(var e=t(),i=""+t,o=i.slice(i.indexOf("[")+1,i.lastIndexOf("]")).replace(/\s+/g,"").split(","),s=0;s<e.length;++s){var a=e[s],u=o[s];if("function"==typeof a){n+=";"+u+"=";var h=""+a;if(a.prototype)if(-1!=h.indexOf("[native code]")){var f=h.indexOf(" ",8)+1;n+=h.slice(f,h.indexOf("(",f))}else for(var l in n+=h,a.prototype)n+=";"+u+".prototype."+l+"="+a.prototype[l];else n+=h}else r[u]=a}return n},V=[],W=function(t){var n=[];for(var r in t)t[r].buffer&&n.push((t[r]=new t[r].constructor(t[r])).buffer);return n},X=function(n,r,e,i){if(!V[e]){for(var o="",s={},a=n.length-1,u=0;u<a;++u)o=R(n[u],o,s);V[e]={c:R(n[a],o,s),e:s}}var h=Q({},V[e].e);return(0,t.default)(V[e].c+";onmessage=function(e){for(var k in e.data)self[k]=e.data[k];onmessage="+r+"}",e,h,W(h),i)},$=function(){return[n,r,e,i,o,s,h,c,x,k,v,C,y,M,S,A,T,D,I,U,Tt,it,ot]},_=function(){return[n,r,e,i,o,s,f,p,w,m,z,b,v,j,N,y,F,E,Z,q,O,G,L,H,T,D,P,K,kt,it]},tt=function(){return[pt,gt,ct,Y,B]},nt=function(){return[vt,dt]},rt=function(){return[yt,ct,J]},et=function(){return[mt]},it=function(t){return postMessage(t,[t.buffer])},ot=function(t){return t&&{out:t.size&&new n(t.size),dictionary:t.dictionary}},st=function(t,n,r,e,i,o){var s=X(r,e,i,(function(t,n){s.terminate(),o(t,n)}));return s.postMessage([t,n],n.consume?[t.buffer]:[]),function(){s.terminate()}},at=function(t){return t.ondata=function(t,n){return postMessage([t,n],[t.buffer])},function(n){n.data.length?(t.push(n.data[0],n.data[1]),postMessage([n.data[0].length])):t.flush()}},ut=function(t,n,r,e,i,o,s){var a,u=X(t,e,i,(function(t,r){t?(u.terminate(),n.ondata.call(n,t)):Array.isArray(r)?1==r.length?(n.queuedSize-=r[0],n.ondrain&&n.ondrain(r[0])):(r[1]&&u.terminate(),n.ondata.call(n,t,r[0],r[1])):s(r)}));u.postMessage(r),n.queuedSize=0,n.push=function(t,r){n.ondata||I(5),a&&n.ondata(I(4,0,1),null,!!r),n.queuedSize+=t.length,u.postMessage([t,a=r],[t.buffer])},n.terminate=function(){u.terminate()},o&&(n.flush=function(){u.postMessage([])})},ht=function(t,n){return t[n]|t[n+1]<<8},ft=function(t,n){return(t[n]|t[n+1]<<8|t[n+2]<<16|t[n+3]<<24)>>>0},lt=function(t,n){return ft(t,n)+4294967296*ft(t,n+4)},ct=function(t,n,r){for(;r;++n)t[n]=r,r>>>=8},pt=function(t,n){var r=n.filename;if(t[0]=31,t[1]=139,t[2]=8,t[8]=n.level<2?4:9==n.level?2:0,t[9]=3,0!=n.mtime&&ct(t,4,Math.floor(new Date(n.mtime||Date.now())/1e3)),r){t[3]=8;for(var e=0;e<=r.length;++e)t[e+10]=r.charCodeAt(e)}},vt=function(t){31==t[0]&&139==t[1]&&8==t[2]||I(6,"invalid gzip data");var n=t[3],r=10;4&n&&(r+=2+(t[10]|t[11]<<8));for(var e=(n>>3&1)+(n>>4&1);e>0;e-=!t[r++]);return r+(2&n)},dt=function(t){var n=t.length;return(t[n-4]|t[n-3]<<8|t[n-2]<<16|t[n-1]<<24)>>>0},gt=function(t){return 10+(t.filename?t.filename.length+1:0)},yt=function(t,n){var r=n.level,e=0==r?0:r<6?1:9==r?3:2;if(t[0]=120,t[1]=e<<6|(n.dictionary&&32),t[1]|=31-(t[0]<<8|t[1])%31,n.dictionary){var i=J();i.p(n.dictionary),ct(t,2,i.d())}},mt=function(t,n){return(8!=(15&t[0])||t[0]>>4>7||(t[0]<<8|t[1])%31)&&I(6,"invalid zlib data"),(t[1]>>5&1)==+!n&&I(6,"invalid zlib data: "+(32&t[1]?"need":"unexpected")+" dictionary"),2+(t[1]>>3&4)};function bt(t,n){return"function"==typeof t&&(n=t,t={}),this.ondata=n,t}var wt=function(){function t(t,r){if("function"==typeof t&&(r=t,t={}),this.ondata=r,this.o=t||{},this.s={l:0,i:32768,w:32768,z:32768},this.b=new n(98304),this.o.dictionary){var e=this.o.dictionary.subarray(-32768);this.b.set(e,32768-e.length),this.s.i=32768-e.length}}return t.prototype.p=function(t,n){this.ondata(K(t,this.o,0,0,this.s),n)},t.prototype.push=function(t,r){this.ondata||I(5),this.s.l&&I(4);var e=t.length+this.s.z;if(e>this.b.length){if(e>2*this.b.length-32768){var i=new n(-32768&e);i.set(this.b.subarray(0,this.s.z)),this.b=i}var o=this.b.length-this.s.z;this.b.set(t.subarray(0,o),this.s.z),this.s.z=this.b.length,this.p(this.b,!1),this.b.set(this.b.subarray(-32768)),this.b.set(t.subarray(o),32768),this.s.z=t.length-o+32768,this.s.i=32766,this.s.w=32768}else this.b.set(t,this.s.z),this.s.z+=t.length;this.s.l=1&r,(this.s.z>this.s.w+8191||r)&&(this.p(this.b,r||!1),this.s.w=this.s.i,this.s.i-=2)},t.prototype.flush=function(){this.ondata||I(5),this.s.l&&I(4),this.p(this.b,!1),this.s.w=this.s.i,this.s.i-=2},t}();_e.Deflate=wt;var xt=function(){return function(t,n){ut([_,function(){return[at,wt]}],this,bt.call(this,t,n),(function(t){var n=new wt(t.data);onmessage=at(n)}),6,1)}}();function zt(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),st(t,n,[_],(function(t){return it(kt(t.data[0],t.data[1]))}),0,r)}function kt(t,n){return K(t,n||{},0,0)}_e.AsyncDeflate=xt,_e.deflate=zt,_e.deflateSync=kt;var Mt=function(){function t(t,r){"function"==typeof t&&(r=t,t={}),this.ondata=r;var e=t&&t.dictionary&&t.dictionary.subarray(-32768);this.s={i:0,b:e?e.length:0},this.o=new n(32768),this.p=new n(0),e&&this.o.set(e)}return t.prototype.e=function(t){if(this.ondata||I(5),this.d&&I(4),this.p.length){if(t.length){var r=new n(this.p.length+t.length);r.set(this.p),r.set(t,this.p.length),this.p=r}}else this.p=t},t.prototype.c=function(t){this.s.i=+(this.d=t||!1);var n=this.s.b,r=U(this.p,this.s,this.o);this.ondata(D(r,n,this.s.b),this.d),this.o=D(r,this.s.b-32768),this.s.b=this.o.length,this.p=D(this.p,this.s.p/8|0),this.s.p&=7},t.prototype.push=function(t,n){this.e(t),this.c(n)},t}();_e.Inflate=Mt;var St=function(){return function(t,n){ut([$,function(){return[at,Mt]}],this,bt.call(this,t,n),(function(t){var n=new Mt(t.data);onmessage=at(n)}),7,0)}}();function At(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),st(t,n,[$],(function(t){return it(Tt(t.data[0],ot(t.data[1])))}),1,r)}function Tt(t,n){return U(t,{i:2},n&&n.out,n&&n.dictionary)}_e.AsyncInflate=St,_e.inflate=At,_e.inflateSync=Tt;var Dt=function(){function t(t,n){this.c=Y(),this.l=0,this.v=1,wt.call(this,t,n)}return t.prototype.push=function(t,n){this.c.p(t),this.l+=t.length,wt.prototype.push.call(this,t,n)},t.prototype.p=function(t,n){var r=K(t,this.o,this.v&&gt(this.o),n&&8,this.s);this.v&&(pt(r,this.o),this.v=0),n&&(ct(r,r.length-8,this.c.d()),ct(r,r.length-4,this.l)),this.ondata(r,n)},t.prototype.flush=function(){wt.prototype.flush.call(this)},t}();_e.Gzip=Dt,_e.Compress=Dt;var Ct=function(){return function(t,n){ut([_,tt,function(){return[at,wt,Dt]}],this,bt.call(this,t,n),(function(t){var n=new Dt(t.data);onmessage=at(n)}),8,1)}}();function It(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),st(t,n,[_,tt,function(){return[Ut]}],(function(t){return it(Ut(t.data[0],t.data[1]))}),2,r)}function Ut(t,n){n||(n={});var r=Y(),e=t.length;r.p(t);var i=K(t,n,gt(n),8),o=i.length;return pt(i,n),ct(i,o-8,r.d()),ct(i,o-4,e),i}_e.AsyncGzip=Ct,_e.AsyncCompress=Ct,_e.gzip=It,_e.compress=It,_e.gzipSync=Ut,_e.compressSync=Ut;var Ft=function(){function t(t,n){this.v=1,this.r=0,Mt.call(this,t,n)}return t.prototype.push=function(t,r){if(Mt.prototype.e.call(this,t),this.r+=t.length,this.v){var e=this.p.subarray(this.v-1),i=e.length>3?vt(e):4;if(i>e.length){if(!r)return}else this.v>1&&this.onmember&&this.onmember(this.r-e.length);this.p=e.subarray(i),this.v=0}Mt.prototype.c.call(this,r),!this.s.f||this.s.l||r||(this.v=T(this.s.p)+9,this.s={i:0},this.o=new n(0),this.push(new n(0),r))},t}();_e.Gunzip=Ft;var Et=function(){return function(t,n){var r=this;ut([$,nt,function(){return[at,Mt,Ft]}],this,bt.call(this,t,n),(function(t){var n=new Ft(t.data);n.onmember=function(t){return postMessage(t)},onmessage=at(n)}),9,0,(function(t){return r.onmember&&r.onmember(t)}))}}();function Zt(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),st(t,n,[$,nt,function(){return[qt]}],(function(t){return it(qt(t.data[0],t.data[1]))}),3,r)}function qt(t,r){var e=vt(t);return e+8>t.length&&I(6,"invalid gzip data"),U(t.subarray(e,-8),{i:2},r&&r.out||new n(dt(t)),r&&r.dictionary)}_e.AsyncGunzip=Et,_e.gunzip=Zt,_e.gunzipSync=qt;var Ot=function(){function t(t,n){this.c=J(),this.v=1,wt.call(this,t,n)}return t.prototype.push=function(t,n){this.c.p(t),wt.prototype.push.call(this,t,n)},t.prototype.p=function(t,n){var r=K(t,this.o,this.v&&(this.o.dictionary?6:2),n&&4,this.s);this.v&&(yt(r,this.o),this.v=0),n&&ct(r,r.length-4,this.c.d()),this.ondata(r,n)},t.prototype.flush=function(){wt.prototype.flush.call(this)},t}();_e.Zlib=Ot;var Gt=function(){return function(t,n){ut([_,rt,function(){return[at,wt,Ot]}],this,bt.call(this,t,n),(function(t){var n=new Ot(t.data);onmessage=at(n)}),10,1)}}();function Lt(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),st(t,n,[_,rt,function(){return[Ht]}],(function(t){return it(Ht(t.data[0],t.data[1]))}),4,r)}function Ht(t,n){n||(n={});var r=J();r.p(t);var e=K(t,n,n.dictionary?6:2,4);return yt(e,n),ct(e,e.length-4,r.d()),e}_e.AsyncZlib=Gt,_e.zlib=Lt,_e.zlibSync=Ht;var jt=function(){function t(t,n){Mt.call(this,t,n),this.v=t&&t.dictionary?2:1}return t.prototype.push=function(t,n){if(Mt.prototype.e.call(this,t),this.v){if(this.p.length<6&&!n)return;this.p=this.p.subarray(mt(this.p,this.v-1)),this.v=0}n&&(this.p.length<4&&I(6,"invalid zlib data"),this.p=this.p.subarray(0,-4)),Mt.prototype.c.call(this,n)},t}();_e.Unzlib=jt;var Nt=function(){return function(t,n){ut([$,et,function(){return[at,Mt,jt]}],this,bt.call(this,t,n),(function(t){var n=new jt(t.data);onmessage=at(n)}),11,0)}}();function Pt(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),st(t,n,[$,et,function(){return[Bt]}],(function(t){return it(Bt(t.data[0],ot(t.data[1])))}),5,r)}function Bt(t,n){return U(t.subarray(mt(t,n&&n.dictionary),-4),{i:2},n&&n.out,n&&n.dictionary)}_e.AsyncUnzlib=Nt,_e.unzlib=Pt,_e.unzlibSync=Bt;var Yt=function(){function t(t,n){this.o=bt.call(this,t,n)||{},this.G=Ft,this.I=Mt,this.Z=jt}return t.prototype.i=function(){var t=this;this.s.ondata=function(n,r){t.ondata(n,r)}},t.prototype.push=function(t,r){if(this.ondata||I(5),this.s)this.s.push(t,r);else{if(this.p&&this.p.length){var e=new n(this.p.length+t.length);e.set(this.p),e.set(t,this.p.length)}else this.p=t;this.p.length>2&&(this.s=31==this.p[0]&&139==this.p[1]&&8==this.p[2]?new this.G(this.o):8!=(15&this.p[0])||this.p[0]>>4>7||(this.p[0]<<8|this.p[1])%31?new this.I(this.o):new this.Z(this.o),this.i(),this.s.push(this.p,r),this.p=null)}},t}();_e.Decompress=Yt;var Jt=function(){function t(t,n){Yt.call(this,t,n),this.queuedSize=0,this.G=Et,this.I=St,this.Z=Nt}return t.prototype.i=function(){var t=this;this.s.ondata=function(n,r,e){t.ondata(n,r,e)},this.s.ondrain=function(n){t.queuedSize-=n,t.ondrain&&t.ondrain(n)}},t.prototype.push=function(t,n){this.queuedSize+=t.length,Yt.prototype.push.call(this,t,n)},t}();function Kt(t,n,r){return r||(r=n,n={}),"function"!=typeof r&&I(7),31==t[0]&&139==t[1]&&8==t[2]?Zt(t,n,r):8!=(15&t[0])||t[0]>>4>7||(t[0]<<8|t[1])%31?At(t,n,r):Pt(t,n,r)}function Qt(t,n){return 31==t[0]&&139==t[1]&&8==t[2]?qt(t,n):8!=(15&t[0])||t[0]>>4>7||(t[0]<<8|t[1])%31?Tt(t,n):Bt(t,n)}_e.AsyncDecompress=Jt,_e.decompress=Kt,_e.decompressSync=Qt;var Rt=function(t,r,e,i){for(var o in t){var s=t[o],a=r+o,u=i;Array.isArray(s)&&(u=Q(i,s[1]),s=s[0]),s instanceof n?e[a]=[s,u]:(e[a+="/"]=[new n(0),u],Rt(s,a,e,i))}},Vt="undefined"!=typeof TextEncoder&&new TextEncoder,Wt="undefined"!=typeof TextDecoder&&new TextDecoder,Xt=0;try{Wt.decode(N,{stream:!0}),Xt=1}catch(t){}var $t=function(t){for(var n="",r=0;;){var e=t[r++],i=(e>127)+(e>223)+(e>239);if(r+i>t.length)return{s:n,r:D(t,r-1)};i?3==i?(e=((15&e)<<18|(63&t[r++])<<12|(63&t[r++])<<6|63&t[r++])-65536,n+=String.fromCharCode(55296|e>>10,56320|1023&e)):n+=String.fromCharCode(1&i?(31&e)<<6|63&t[r++]:(15&e)<<12|(63&t[r++])<<6|63&t[r++]):n+=String.fromCharCode(e)}},_t=function(){function t(t){this.ondata=t,Xt?this.t=new TextDecoder:this.p=N}return t.prototype.push=function(t,r){if(this.ondata||I(5),r=!!r,this.t)return this.ondata(this.t.decode(t,{stream:!0}),r),void(r&&(this.t.decode().length&&I(8),this.t=null));this.p||I(4);var e=new n(this.p.length+t.length);e.set(this.p),e.set(t,this.p.length);var i=$t(e),o=i.s,s=i.r;r?(s.length&&I(8),this.p=null):this.p=s,this.ondata(o,r)},t}();_e.DecodeUTF8=_t;var tn=function(){function t(t){this.ondata=t}return t.prototype.push=function(t,n){this.ondata||I(5),this.d&&I(4),this.ondata(nn(t),this.d=n||!1)},t}();function nn(t,r){if(r){for(var e=new n(t.length),i=0;i<t.length;++i)e[i]=t.charCodeAt(i);return e}if(Vt)return Vt.encode(t);var o=t.length,s=new n(t.length+(t.length>>1)),a=0,u=function(t){s[a++]=t};for(i=0;i<o;++i){if(a+5>s.length){var h=new n(a+8+(o-i<<1));h.set(s),s=h}var f=t.charCodeAt(i);f<128||r?u(f):f<2048?(u(192|f>>6),u(128|63&f)):f>55295&&f<57344?(u(240|(f=65536+(1047552&f)|1023&t.charCodeAt(++i))>>18),u(128|f>>12&63),u(128|f>>6&63),u(128|63&f)):(u(224|f>>12),u(128|f>>6&63),u(128|63&f))}return D(s,0,a)}function rn(t,n){if(n){for(var r="",e=0;e<t.length;e+=16384)r+=String.fromCharCode.apply(null,t.subarray(e,e+16384));return r}if(Wt)return Wt.decode(t);var i=$t(t),o=i.s;return(r=i.r).length&&I(8),o}_e.EncodeUTF8=tn,_e.strToU8=nn,_e.strFromU8=rn;var en=function(t){return 1==t?3:t<6?2:9==t?1:0},on=function(t,n){return n+30+ht(t,n+26)+ht(t,n+28)},sn=function(t,n,r){var e=ht(t,n+28),i=rn(t.subarray(n+46,n+46+e),!(2048&ht(t,n+8))),o=n+46+e,s=ft(t,n+20),a=r&&4294967295==s?an(t,o):[s,ft(t,n+24),ft(t,n+42)],u=a[0],h=a[1],f=a[2];return[ht(t,n+10),u,h,i,o+ht(t,n+30)+ht(t,n+32),f]},an=function(t,n){for(;1!=ht(t,n);n+=4+ht(t,n+2));return[lt(t,n+12),lt(t,n+4),lt(t,n+20)]},un=function(t){var n=0;if(t)for(var r in t){var e=t[r].length;e>65535&&I(9),n+=e+4}return n},hn=function(t,n,r,e,i,o,s,a){var u=e.length,h=r.extra,f=a&&a.length,l=un(h);ct(t,n,null!=s?33639248:67324752),n+=4,null!=s&&(t[n++]=20,t[n++]=r.os),t[n]=20,n+=2,t[n++]=r.flag<<1|(o<0&&8),t[n++]=i&&8,t[n++]=255&r.compression,t[n++]=r.compression>>8;var c=new Date(null==r.mtime?Date.now():r.mtime),p=c.getFullYear()-1980;if((p<0||p>119)&&I(10),ct(t,n,p<<25|c.getMonth()+1<<21|c.getDate()<<16|c.getHours()<<11|c.getMinutes()<<5|c.getSeconds()>>1),n+=4,-1!=o&&(ct(t,n,r.crc),ct(t,n+4,o<0?-o-2:o),ct(t,n+8,r.size)),ct(t,n+12,u),ct(t,n+14,l),n+=16,null!=s&&(ct(t,n,f),ct(t,n+6,r.attrs),ct(t,n+10,s),n+=14),t.set(e,n),n+=u,l)for(var v in h){var d=h[v],g=d.length;ct(t,n,+v),ct(t,n+2,g),t.set(d,n+4),n+=4+g}return f&&(t.set(a,n),n+=f),n},fn=function(t,n,r,e,i){ct(t,n,101010256),ct(t,n+8,r),ct(t,n+10,r),ct(t,n+12,e),ct(t,n+16,i)},ln=function(){function t(t){this.filename=t,this.c=Y(),this.size=0,this.compression=0}return t.prototype.process=function(t,n){this.ondata(null,t,n)},t.prototype.push=function(t,n){this.ondata||I(5),this.c.p(t),this.size+=t.length,n&&(this.crc=this.c.d()),this.process(t,n||!1)},t}();_e.ZipPassThrough=ln;var cn=function(){function t(t,n){var r=this;n||(n={}),ln.call(this,t),this.d=new wt(n,(function(t,n){r.ondata(null,t,n)})),this.compression=8,this.flag=en(n.level)}return t.prototype.process=function(t,n){try{this.d.push(t,n)}catch(t){this.ondata(t,null,n)}},t.prototype.push=function(t,n){ln.prototype.push.call(this,t,n)},t}();_e.ZipDeflate=cn;var pn=function(){function t(t,n){var r=this;n||(n={}),ln.call(this,t),this.d=new xt(n,(function(t,n,e){r.ondata(t,n,e)})),this.compression=8,this.flag=en(n.level),this.terminate=this.d.terminate}return t.prototype.process=function(t,n){this.d.push(t,n)},t.prototype.push=function(t,n){ln.prototype.push.call(this,t,n)},t}();_e.AsyncZipDeflate=pn;var vn=function(){function t(t){this.ondata=t,this.u=[],this.d=1}return t.prototype.add=function(t){var r=this;if(this.ondata||I(5),2&this.d)this.ondata(I(4+8*(1&this.d),0,1),null,!1);else{var e=nn(t.filename),i=e.length,o=t.comment,s=o&&nn(o),a=i!=t.filename.length||s&&o.length!=s.length,u=i+un(t.extra)+30;i>65535&&this.ondata(I(11,0,1),null,!1);var h=new n(u);hn(h,0,t,e,a,-1);var f=[h],l=function(){for(var t=0,n=f;t<n.length;t++)r.ondata(null,n[t],!1);f=[]},c=this.d;this.d=0;var p=this.u.length,v=Q(t,{f:e,u:a,o:s,t:function(){t.terminate&&t.terminate()},r:function(){if(l(),c){var t=r.u[p+1];t?t.r():r.d=1}c=1}}),d=0;t.ondata=function(e,i,o){if(e)r.ondata(e,i,o),r.terminate();else if(d+=i.length,f.push(i),o){var s=new n(16);ct(s,0,134695760),ct(s,4,t.crc),ct(s,8,d),ct(s,12,t.size),f.push(s),v.c=d,v.b=u+d+16,v.crc=t.crc,v.size=t.size,c&&v.r(),c=1}else c&&l()},this.u.push(v)}},t.prototype.end=function(){var t=this;2&this.d?this.ondata(I(4+8*(1&this.d),0,1),null,!0):(this.d?this.e():this.u.push({r:function(){1&t.d&&(t.u.splice(-1,1),t.e())},t:function(){}}),this.d=3)},t.prototype.e=function(){for(var t=0,r=0,e=0,i=0,o=this.u;i<o.length;i++)e+=46+(h=o[i]).f.length+un(h.extra)+(h.o?h.o.length:0);for(var s=new n(e+22),a=0,u=this.u;a<u.length;a++){var h;hn(s,t,h=u[a],h.f,h.u,-h.c-2,r,h.o),t+=46+h.f.length+un(h.extra)+(h.o?h.o.length:0),r+=h.b}fn(s,t,this.u.length,e,r),this.ondata(null,s,!0),this.d=2},t.prototype.terminate=function(){for(var t=0,n=this.u;t<n.length;t++)n[t].t();this.d=2},t}();function dn(t,r,e){e||(e=r,r={}),"function"!=typeof e&&I(7);var i={};Rt(t,"",i,r);var o=Object.keys(i),s=o.length,a=0,u=0,h=s,f=Array(s),l=[],c=function(){for(var t=0;t<l.length;++t)l[t]()},p=function(t,n){xn((function(){e(t,n)}))};xn((function(){p=e}));var v=function(){var t=new n(u+22),r=a,e=u-a;u=0;for(var i=0;i<h;++i){var o=f[i];try{var s=o.c.length;hn(t,u,o,o.f,o.u,s);var l=30+o.f.length+un(o.extra),c=u+l;t.set(o.c,c),hn(t,a,o,o.f,o.u,s,u,o.m),a+=16+l+(o.m?o.m.length:0),u=c+s}catch(t){return p(t,null)}}fn(t,a,f.length,e,r),p(null,t)};s||v();for(var d=function(t){var n=o[t],r=i[n],e=r[0],h=r[1],d=Y(),g=e.length;d.p(e);var y=nn(n),m=y.length,b=h.comment,w=b&&nn(b),x=w&&w.length,z=un(h.extra),k=0==h.level?0:8,M=function(r,e){if(r)c(),p(r,null);else{var i=e.length;f[t]=Q(h,{size:g,crc:d.d(),c:e,f:y,m:w,u:m!=n.length||w&&b.length!=x,compression:k}),a+=30+m+z+i,u+=76+2*(m+z)+(x||0)+i,--s||v()}};if(m>65535&&M(I(11,0,1),null),k)if(g<16e4)try{M(null,kt(e,h))}catch(t){M(t,null)}else l.push(zt(e,h,M));else M(null,e)},g=0;g<h;++g)d(g);return c}function gn(t,r){r||(r={});var e={},i=[];Rt(t,"",e,r);var o=0,s=0;for(var a in e){var u=e[a],h=u[0],f=u[1],l=0==f.level?0:8,c=(M=nn(a)).length,p=f.comment,v=p&&nn(p),d=v&&v.length,g=un(f.extra);c>65535&&I(11);var y=l?kt(h,f):h,m=y.length,b=Y();b.p(h),i.push(Q(f,{size:h.length,crc:b.d(),c:y,f:M,m:v,u:c!=a.length||v&&p.length!=d,o:o,compression:l})),o+=30+c+g+m,s+=76+2*(c+g)+(d||0)+m}for(var w=new n(s+22),x=o,z=s-o,k=0;k<i.length;++k){var M;hn(w,(M=i[k]).o,M,M.f,M.u,M.c.length);var S=30+M.f.length+un(M.extra);w.set(M.c,M.o+S),hn(w,o,M,M.f,M.u,M.c.length,M.o,M.m),o+=16+S+(M.m?M.m.length:0)}return fn(w,o,i.length,z,x),w}_e.Zip=vn,_e.zip=dn,_e.zipSync=gn;var yn=function(){function t(){}return t.prototype.push=function(t,n){this.ondata(null,t,n)},t.compression=0,t}();_e.UnzipPassThrough=yn;var mn=function(){function t(){var t=this;this.i=new Mt((function(n,r){t.ondata(null,n,r)}))}return t.prototype.push=function(t,n){try{this.i.push(t,n)}catch(t){this.ondata(t,null,n)}},t.compression=8,t}();_e.UnzipInflate=mn;var bn=function(){function t(t,n){var r=this;n<32e4?this.i=new Mt((function(t,n){r.ondata(null,t,n)})):(this.i=new St((function(t,n,e){r.ondata(t,n,e)})),this.terminate=this.i.terminate)}return t.prototype.push=function(t,n){this.i.terminate&&(t=D(t,0)),this.i.push(t,n)},t.compression=8,t}();_e.AsyncUnzipInflate=bn;var wn=function(){function t(t){this.onfile=t,this.k=[],this.o={0:yn},this.p=N}return t.prototype.push=function(t,r){var e=this;if(this.onfile||I(5),this.p||I(4),this.c>0){var i=Math.min(this.c,t.length),o=t.subarray(0,i);if(this.c-=i,this.d?this.d.push(o,!this.c):this.k[0].push(o),(t=t.subarray(i)).length)return this.push(t,r)}else{var s=0,a=0,u=void 0,h=void 0;this.p.length?t.length?((h=new n(this.p.length+t.length)).set(this.p),h.set(t,this.p.length)):h=this.p:h=t;for(var f=h.length,l=this.c,c=l&&this.d,p=function(){var t,n=ft(h,a);if(67324752==n){s=1,u=a,v.d=null,v.c=0;var r=ht(h,a+6),i=ht(h,a+8),o=2048&r,c=8&r,p=ht(h,a+26),d=ht(h,a+28);if(f>a+30+p+d){var g=[];v.k.unshift(g),s=2;var y,m=ft(h,a+18),b=ft(h,a+22),w=rn(h.subarray(a+30,a+=30+p),!o);4294967295==m?(t=c?[-2]:an(h,a),m=t[0],b=t[1]):c&&(m=-1),a+=d,v.c=m;var x={name:w,compression:i,start:function(){if(x.ondata||I(5),m){var t=e.o[i];t||x.ondata(I(14,"unknown compression type "+i,1),null,!1),(y=m<0?new t(w):new t(w,m,b)).ondata=function(t,n,r){x.ondata(t,n,r)};for(var n=0,r=g;n<r.length;n++)y.push(r[n],!1);e.k[0]==g&&e.c?e.d=y:y.push(N,!0)}else x.ondata(null,N,!0)},terminate:function(){y&&y.terminate&&y.terminate()}};m>=0&&(x.size=m,x.originalSize=b),v.onfile(x)}return"break"}if(l){if(134695760==n)return u=a+=12+(-2==l&&8),s=3,v.c=0,"break";if(33639248==n)return u=a-=4,s=3,v.c=0,"break"}},v=this;a<f-4&&"break"!==p();++a);if(this.p=N,l<0){var d=h.subarray(0,s?u-12-(-2==l&&8)-(134695760==ft(h,u-16)&&4):a);c?c.push(d,!!s):this.k[+(2==s)].push(d)}if(2&s)return this.push(h.subarray(a),r);this.p=h.subarray(a)}r&&(this.c&&I(13),this.p=null)},t.prototype.register=function(t){this.o[t.compression]=t},t}();_e.Unzip=wn;var xn="function"==typeof queueMicrotask?queueMicrotask:"function"==typeof setTimeout?setTimeout:function(t){t()};function zn(t,r,e){e||(e=r,r={}),"function"!=typeof e&&I(7);var i=[],o=function(){for(var t=0;t<i.length;++t)i[t]()},s={},a=function(t,n){xn((function(){e(t,n)}))};xn((function(){a=e}));for(var u=t.length-22;101010256!=ft(t,u);--u)if(!u||t.length-u>65558)return a(I(13,0,1),null),o;var h=ht(t,u+8);if(h){var f=h,l=ft(t,u+16),c=4294967295==l||65535==f;if(c){var p=ft(t,u-12);(c=101075792==ft(t,p))&&(f=h=ft(t,p+32),l=ft(t,p+48))}for(var v=r&&r.filter,d=function(r){var e=sn(t,l,c),u=e[0],f=e[1],p=e[2],d=e[3],g=e[4],y=on(t,e[5]);l=g;var m=function(t,n){t?(o(),a(t,null)):(n&&(s[d]=n),--h||a(null,s))};if(!v||v({name:d,size:f,originalSize:p,compression:u}))if(u)if(8==u){var b=t.subarray(y,y+f);if(p<524288||f>.8*p)try{m(null,Tt(b,{out:new n(p)}))}catch(t){m(t,null)}else i.push(At(b,{size:p},m))}else m(I(14,"unknown compression type "+u,1),null);else m(null,D(t,y,y+f));else m(null,null)},g=0;g<f;++g)d()}else a(null,{});return o}function kn(t,r){for(var e={},i=t.length-22;101010256!=ft(t,i);--i)(!i||t.length-i>65558)&&I(13);var o=ht(t,i+8);if(!o)return{};var s=ft(t,i+16),a=4294967295==s||65535==o;if(a){var u=ft(t,i-12);(a=101075792==ft(t,u))&&(o=ft(t,u+32),s=ft(t,u+48))}for(var h=r&&r.filter,f=0;f<o;++f){var l=sn(t,s,a),c=l[0],p=l[1],v=l[2],d=l[3],g=l[4],y=on(t,l[5]);s=g,h&&!h({name:d,size:p,originalSize:v,compression:c})||(c?8==c?e[d]=Tt(t.subarray(y,y+p),{out:new n(v)}):I(14,"unknown compression type "+c):e[d]=D(t,y,y+p))}return e}_e.unzip=zn,_e.unzipSync=kn;return _e});;
const RPLCodec=module.exports;
;(() => {
'use strict';
const marker='<!--RPLZ238:', maxBytes=16*1024*1024;
const codec=RPLCodec, utf=new TextEncoder(), decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const info=s=>typeof s==='string' && s.startsWith(marker) && /^<!--RPLZ238:(\d{1,8}):(\d{1,8}):/.exec(s);
const size=s=>Number(info(s)?.[1])||s?.length||0;
function expand(s){
 const m=info(s); if(!m)return s;
 const n=Number(m[2]); if(!n||n>maxBytes||!s.endsWith('-->'))throw Error('面板快照长度异常');
 const packed=codec.strToU8(atob(s.slice(m[0].length,-3)),true);
 const data=codec.unzlibSync(packed,{out:new Uint8Array(n)});
 let a=1,b=0;for(let i=0;i<data.length;i++){a=(a+data[i])%65521;b=(b+a)%65521;}
 if(data.length!==n||new DataView(packed.buffer,packed.byteOffset,packed.length).getUint32(packed.length-4)!==((b<<16|a)>>>0))throw Error('快照校验失败');
 const html=decode.decode(data);if(html.length!==Number(m[1]))throw Error('面板长度不符');return html;
}
function pack(s){
 if(typeof s!=='string'||s.length<24576||s.length>maxBytes||info(s))return s;
 const bytes=utf.encode(s);if(bytes.length>maxBytes)return s;
 const z=codec.zlibSync(bytes,{level:2}); if(z.length*1.5>=s.length)return s;
 const out=marker+s.length+':'+bytes.length+':'+btoa(codec.strFromU8(z,true))+'-->';
 return expand(out)===s?out:s;
}
function mapMessage(msg,fn){
 const b=msg?.uiTemplateBlocks;if(!b||Array.isArray(b)||typeof b!=='object')return msg;
 let copy;for(const side of ['top','bottom'])if(Array.isArray(b[side])){
  const mapped=b[side].map(fn);if(mapped.some((v,i)=>v!==b[side][i])){copy ||= {...b};copy[side]=mapped;}
 }
 return copy?{...msg,uiTemplateBlocks:copy}:msg;
}
const shrink=msg=>mapMessage(msg,pack), restore=msg=>mapMessage(msg,expand);
// Native JSON.parse handles individual messages. Split only the top-level messages array;
// escaped quotes, nested arrays, braces in text and UTF-8 chunk boundaries are independent.
async function read(file,valid){
 const records=[],big=file.size>=32*1048576, decoder=new TextDecoder('utf-8',{fatal:true});
 let depth=0,str=false,escape=false,array=false,header='',piece='',rows=[],line=1,cancel=false,bar,db,seq=0,staged=0,total=0;
 const dbName='RPChatTemp238_'+crypto.getRandomValues(new Uint32Array(4)).join('_');
 function check(){if(cancel||!valid())throw Error('导入已取消或角色已切换');}
 function transaction(mode,call){return new Promise((resolve,reject)=>{const tx=db.transaction('rows',mode);tx.onabort=()=>reject(tx.error||Error('聊天暂存失败'));const req=call(tx.objectStore('rows'));tx.oncomplete=()=>resolve(req.result);});}
 function parse(s){try{return JSON.parse(s);}catch{throw Error('第 '+line+' 行记录格式错误或文件截断');}}
 function take(){const msg=parse(piece);if(!msg||typeof msg!=='object'||Array.isArray(msg))throw Error('分支包含无效消息');rows.push(shrink(msg));piece='';total++;}
 function finish(){
  if(str||array||depth)throw Error('第 '+line+' 行未闭合');
  if(header){const record=parse(header+piece);if(!Array.isArray(record.messages)||record.messages.length)throw Error('分支结构异常');record.messages=rows;records.push(record);rows=[];header='';}
  else if(piece.trim()){const item=parse(piece);records.push(records.length&&records[0]?.type==='rp-hub-branch-chat'?item:shrink(item));}
  piece='';line++;
 }
 function scan(text){
  let start=0;
  for(let i=0;i<text.length;i++){
   const ch=text[i];if(ch==='\n'){piece+=text.slice(start,i);finish();start=i+1;continue;}
   if(str){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')str=false;continue;}
   if(ch==='"'){str=true;continue;}
   if(ch==='['||ch==='{'){
    if(ch==='['&&depth===1&&records[0]?.type==='rp-hub-branch-chat'){
     const pre=piece+text.slice(start,i);if(/"messages"\s*:\s*$/.test(pre)){
      if(header)throw Error('同一分支有多个消息数组');header=pre+'[]';array=true;piece='';start=i+1;
     }
    }
    if(++depth>256)throw Error('聊天数据嵌套过深');continue;
   }
   if(array&&depth===2&&(ch===','||ch===']')){
    piece+=text.slice(start,i);if(ch===','||piece.trim()||rows.length)take();piece='';start=i+1;
    if(ch===']'){depth--;array=false;}continue;
   }
   if(ch==='}'||ch===']')if(--depth<0)throw Error('聊天括号不匹配');
  }
  piece+=text.slice(start);if(piece.length>134217728)throw Error('单条消息或清单超过可处理范围');
 }
 let pending=[],approx=0;
 async function flush(){if(!pending.length)return;const id=seq++;const group=pending;pending=[];approx=0;await transaction('readwrite',s=>s.add(group,id));}
 const refs=[];
 async function stage(list,from){for(let i=from;i<list.length;i++){
  const m=list[i];if(!m||typeof m!=='object'||Array.isArray(m))throw Error('无效聊天数据');
  approx+=JSON.stringify(m).length;pending.push(m);refs.push([list,i]);list[i]=null;if(approx>=1048576)await flush();
 }}
 try{
  if(big){
   bar=document.createElement('button');bar.type='button';bar.style.cssText='position:fixed;bottom:12%;left:50%;transform:translateX(-50%);padding:14px;border-radius:15px;background:#30334a;color:white;z-index:2147483646;white-space:nowrap';bar.onclick=()=>{cancel=true;};bar.textContent='准备读取 · 点击取消';document.body.appendChild(bar);
   db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore('rows');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  }
  const step=512*1024;let last=performance.now(),processed=0;
  for(let pos=0;pos<file.size;pos+=step){
   check();const chunk=await file.slice(pos,pos+step).arrayBuffer();scan(decoder.decode(chunk,{stream:true}));
   if(big){
    if(records[0]?.type==='rp-hub-branch-chat'){
     processed=Math.max(processed,1);
     while(processed<records.length){const list=records[processed++].messages;if(!Array.isArray(list))throw Error('分支聊天数据不完整');await stage(list,staged);staged=0;}
     await stage(rows,staged);staged=rows.length;
    }else if(records.length){await stage(records,processed);processed=records.length;}
    if(performance.now()-last>70){bar.textContent='读取 '+Math.floor(pos/file.size*100)+'% · '+(total||records.length)+' 条 · 点击取消';await new Promise(r=>setTimeout(r,0));last=performance.now();}
   }
  }
  scan(decoder.decode());finish();check();
  if(big){await flush();let n=0;for(let j=0;j<seq;j++){check();bar.textContent='校验暂存 '+(j+1)+'/'+seq+' · 点击取消';const batch=await transaction('readonly',s=>s.get(j));if(!Array.isArray(batch))throw Error('缺少聊天暂存块');for(const row of batch){const [list,i]=refs[n++];list[i]=row;}}if(n!==refs.length)throw Error('暂存条数不符');}
  check();return records;
 }finally{bar?.remove();if(db){db.close();indexedDB.deleteDatabase(dbName);}}
}
// 老 WebView 没有 DecompressionStream。复用内置解码器，分段解压并核对 zlib 尾部校验值。
function inflateZlib(bytes, append) {
    let a = 1, b = 0;
    const stream = new codec.Unzlib(chunk => {
        append(chunk);
        for (let i = 0; i < chunk.length; i++) {
            a = (a + chunk[i]) % 65521;
            b = (b + a) % 65521;
        }
    });
    const step = 8192;
    for (let pos = 0; pos < bytes.length; pos += step)
        stream.push(bytes.subarray(pos, pos + step), pos + step >= bytes.length);
    if (bytes.length < 6 || new DataView(bytes.buffer, bytes.byteOffset, bytes.length).getUint32(bytes.length - 4) !== ((b << 16 | a) >>> 0))
        throw new Error('压缩数据校验失败');
}
window.RPLarge=Object.freeze({read,pack,expand,shrink,restore,size,inflateZlib});
})();

})();
// RP-Hub data services: storage, memory, context, branches and UI-template state.

// --- Storage ---
(function () {
    const DB_NAME = 'RPHubDB';
    const LEGACY_DB_NAME = String.fromCharCode(83, 105, 108, 108, 121, 84, 97, 118, 101, 114, 110, 68, 66);
    const STORAGE_PREFIX = 'rp_hub_';
    const LEGACY_STORAGE_PREFIX = String.fromCharCode(115, 105, 108, 108, 121, 95, 116, 97, 118, 101, 114, 110, 95);
    const DB_VERSION = 2;
    const LOCAL_MIRROR_KEY = '__rp_local_mirror_revision';
    const LOCAL_RECOVERY_KEY = '__rp_local_mirror_recovery';
    const ROLLING_META = '__rp_rolling__:';
    const ROLLING_EPOCH = ROLLING_META + 'epoch';
    const LOCAL_RECOVERY_WRITE = { mirror: false, force: true, clone: false };
    const generateUUID = () => window.RPHubUtils?.generateUUID?.() ?? crypto.randomUUID();
    const initialReads = new Map();
    const pendingCardReads = new Map();
    let pendingMirrors = 0, latestMirrorRevision;
    // 手机文件夹里的副本写失败后，只记下失败的那几条；它们下次保存时整份重写，补好就恢复平常的增量写入。
    // 启动时的整体同步没做完则分不清缺哪些，留到下次启动重新同步（mirrorResync）。
    let mirrorFailed = false, mirrorResync = false;
    const staleMirrors = new Set();
    const mirrorNeedsRepair = key => mirrorFailed && staleMirrors.has(key);
    const announceMirror = error => {
        try { window.dispatchEvent(new CustomEvent('rp-mirror-state', { detail: { error: error || null } })); } catch (_) {}
    };
    const noteMirrorFailure = (keys, error) => {
        mirrorFailed = true;
        const records = keys.filter(key => !isPrivateChunkKey(key));
        // 分块只能通过它的目录找回来；单独失败的分块不知道属于谁，交给下次启动重新同步。
        if (!records.length) mirrorResync = true;
        records.forEach(key => staleMirrors.add(key));
        announceMirror(error);
    };
    const noteMirrorSaved = keys => {
        if (!mirrorFailed) return;
        keys.forEach(key => staleMirrors.delete(key));
        if (staleMirrors.size || mirrorResync) return;
        mirrorFailed = false;
        announceMirror(null);
    };
    let mainDb = null;
    let legacyDb = null;
    let initPromise = null;
    let reopenPromise = null;
    // A cloud restore pauses the page's own saves so its stale state cannot overwrite what comes in; the page
    // reloads afterwards. Writes passed `force` still go through.
    let writesPaused = false;

    const openAppDB = (name, version = DB_VERSION) => new Promise((resolve, reject) => {
        const request = indexedDB.open(name, version);
        let settled = false;
        const fail = error => { settled = true; clearTimeout(timer); reject(error); };
        const timer = setTimeout(() => fail(new Error('数据库打开超时，请关闭其他软件页面后重试')), 15000);
        request.onerror = () => fail(request.error);
        request.onblocked = () => fail(new Error('数据库升级被其他页面占用，请关闭其他页面后重试'));
        request.onsuccess = (event) => {
            clearTimeout(timer);
            const db = event.target.result;
            if (settled) { db.close(); return; }
            db.onversionchange = () => db.close();
            resolve(db);
        };
        request.onupgradeneeded = (event) => {
            const database = event.target.result;
            if (!database.objectStoreNames.contains('store')) database.createObjectStore('store');
            // [rphub 2.9.147] 不再往正式库里建导入暂存表：它们已迁到独立的 RPHubStagingDB。
            //   老版本留下的 restore_* 空表不动（删表要升版本，风险大于收益）。
        };
    });

    const reportStorageBoot = (stage, current, total) => {
        if (window.__rpDataReady) return;
        const previous = window.__rpDbBoot;
        window.__rpDbBoot = { stage, current, total, since: previous?.stage === stage ? previous.since : Date.now() };
        window.__rpBootStage = stage;
    };
    const initDB = async () => {
        if (compactingPromise) await compactingPromise.catch(() => {});
        if (reopenPromise) return reopenPromise;
        if (initPromise) return initPromise;
        if (mainDb) return mainDb;
        initPromise = (async () => {
            reportStorageBoot('打开主数据库');
            mainDb = await openAppDB(DB_NAME, DB_VERSION);
            reportStorageBoot('检查数据库列表');
            const dbList = await window.RPStreamImport.listDatabases();
            // 导入大聊天时软件被关掉，会留下用完即弃的暂存库。只在启动时清，那时不会有正在进行的导入。
            if (!window.__rpDataReady) for (const item of dbList || []) {
                if (/^RPChatTemp238_/.test(item?.name)) { try { indexedDB.deleteDatabase(item.name); } catch (_) {} }
            }
            reportStorageBoot('检查存储压缩记录');
            await recoverCompactionIfNeeded(dbList);
            reportStorageBoot('检查导入暂存');
            await window.RPStreamImport.recover(mainDb, dbList);
            try {
                if (navigator.storage && typeof navigator.storage.persist === 'function') {
                    const check = typeof navigator.storage.persisted === 'function'
                        ? navigator.storage.persisted() : Promise.resolve(false);
                    Promise.resolve(check).then(already => already ? true : navigator.storage.persist()).catch(() => {});
                }
            } catch (_) {}
            try {
                const legacyInfo = dbList?.find(item => item?.name === LEGACY_DB_NAME);
                const shouldOpenLegacy = !dbList || !!legacyInfo;
                if (shouldOpenLegacy) {
                    reportStorageBoot('检查旧版数据库');
                    const legacyVersion = Math.max(1, Number(legacyInfo?.version) || 1);
                    legacyDb = await openAppDB(LEGACY_DB_NAME, legacyVersion);
                }
            } catch (error) {
                console.warn('Legacy DB check failed:', error);
            }
            reportStorageBoot('检查本机数据副本');
            await syncLocalFiles({ startup: true });
            return mainDb;
        })();
        try {
            return await initPromise;
        } catch (error) {
            initialReads.clear();
            mainDb?.close();
            mainDb = null;
            throw error;
        } finally {
            initPromise = null;
        }
    };

    // 导入备份的收尾也走这里：副本没写成必须报错，恢复记录才会留到下次启动接着做。只有启动时可以先进去再补。
    const syncLocalFiles = async ({ startup = false } = {}) => {
        if (!window.RPLocalStore?.available) return;
        const db = mainDb;
        const revision = await readOne(db, LOCAL_MIRROR_KEY);
        const value = await readOne(db, 'rp_hub_characters');
        const synchronized = !!revision && revision === window.RPLocalStore.readRevision()
            && (Array.isArray(value) || isCharacterDirectory(value));
        const recoveryPending = !synchronized && !!(await readOne(db, LOCAL_RECOVERY_KEY));
        const cardKeys = new Set(!synchronized && isCharacterDirectory(value) ? value.cards.flatMap(card =>
            [cardRecordKey(CARD_RECORD_PREFIX, card), cardRecordKey(CARD_IMAGE_PREFIX, card)]) : []);
        const entries = synchronized ? [{ key: 'rp_hub_characters', value }]
            : (await readStorageKeys(db)).filter(key => key !== LOCAL_MIRROR_KEY && key !== LOCAL_RECOVERY_KEY
                && !key.startsWith('__rp_restore_commit__:') && (!isPrivateCardKey(key) || cardKeys.has(key)))
                .map(key => key === 'rp_hub_characters' ? { key, value } : { key });
        if (!synchronized) await dbDeleteFrom(db, LOCAL_MIRROR_KEY, LOCAL_RECOVERY_WRITE);
        let mirrorError = null;
        await window.RPLocalStore.initialize(entries, (key, record) => dbSetTo(db, key, record, LOCAL_RECOVERY_WRITE), {
            synchronized, recoveryPending, progress: reportStorageBoot,
            readEntry: key => readOne(db, key),
            putMissing: (key, record) => runStorageWriteTransaction(db, (store, transaction) => {
                checkRecordMissing(store, transaction, key, missing => {
                    if (missing) store.put(record, key);
                });
            }, LOCAL_RECOVERY_WRITE),
            recover: (cards, count, beforePublish) => restoreLocalCardDirectory(db, cards, count, beforePublish)
        }).catch(error => {
            // 数据库里有角色目录，说明存档本身是好的，只是手机文件夹里的副本没写成：照常进入，下次启动再同步。
            // 数据库是空的、要靠副本找回时，读写失败仍然必须停下。
            if (!startup || synchronized || !(Array.isArray(value) || isCharacterDirectory(value))) throw error;
            mirrorError = error;
        });
        const characters = entries.find(entry => entry.key === 'rp_hub_characters');
        if (characters) initialReads.set(characters.key, characters.value);
        if (mirrorError) {
            console.warn('Local file copy is incomplete; continuing with the database:', mirrorError);
            mirrorFailed = mirrorResync = true;
            window.__rpMirrorProblem = mirrorError;
        } else if (!synchronized) {
            const next = generateUUID();
            await dbSetTo(db, LOCAL_MIRROR_KEY, next, LOCAL_RECOVERY_WRITE);
            try {
                await window.RPLocalStore.saveRevision(next);
                mirrorFailed = mirrorResync = false;
                staleMirrors.clear();
            } catch (error) {
                if (!startup) throw error;
                mirrorFailed = mirrorResync = true;
                window.__rpMirrorProblem = error;
            }
        }
    };

    const isDatabaseClosingError = (error) => {
        const message = String(error?.message || error || '');
        return /connection is closing|database is closing|close pending/i.test(message);
    };

    const reopenMainDB = async () => {
        if (reopenPromise) return reopenPromise;
        const previous = mainDb;
        mainDb = null;
        try { previous?.close(); } catch (_) { }
        reopenPromise = openAppDB(DB_NAME).then(database => {
            mainDb = database;
            return database;
        });
        try { return await reopenPromise; }
        finally { reopenPromise = null; }
    };
    const reopenAfterStorageError = async (originalError) => {
        try { return await reopenMainDB(); }
        catch (error) {
            try { if (error && error !== originalError && error.cause === undefined) error.cause = originalError; } catch (_) { }
            throw error;
        }
    };

    // 延迟读取的面板只存在于当前会话；通用克隆不能把它当作真正的面板写回。
    const pendingChatPanels = new WeakMap();
    const visibleChatPanels = new WeakMap();
    const chatDisplayViews = new WeakMap();
    const chatPanelWrites = new WeakMap();
    const panelRef = row => {
        const blocks = Vue.toRaw(row?.uiTemplateBlocks);
        return pendingChatPanels.has(blocks) ? blocks : visibleChatPanels.get(blocks);
    };
    const unwrapForStorage = (value, seen = new WeakMap()) => {
        if (value === null || typeof value !== 'object') return value;
        const raw = Vue.toRaw(value);
        if (raw === null || typeof raw !== 'object') return raw;
        if (seen.has(raw)) return seen.get(raw);
        if (pendingChatPanels.has(raw)) throw storageWriteError('StorageDataError', '历史面板尚未读取，已停止写入');
        if (raw instanceof Date) return raw.toISOString();
        if (ArrayBuffer.isView(raw)) return Array.from(raw);
        if (raw instanceof ArrayBuffer) return Array.from(new Uint8Array(raw));

        if (Array.isArray(raw)) {
            const result = [];
            seen.set(raw, result);
            raw.forEach((item, index) => {
                const clonedItem = unwrapForStorage(item, seen);
                result[index] = clonedItem === undefined ? null : clonedItem;
            });
            return result;
        }

        const result = {};
        seen.set(raw, result);
        Object.keys(raw).forEach(key => {
            const item = raw[key];
            if (typeof item === 'function' || typeof item === 'undefined') return;
            const copy = unwrapForStorage(item, seen);
            // 扩展里的同名 JSON 字段应按普通数据原样保存，不能改变副本的原型。
            if (key === '__proto__') Object.defineProperty(result, key, { value: copy, enumerable: true, configurable: true, writable: true });
            else result[key] = copy;
        });
        return result;
    };

    // [rphub 2.9.051] unwrapForStorage 本身已经逐节点重建了整棵树（新数组、新对象、
    //   Date→ISO、TypedArray→普通数组、循环引用用 WeakMap 保留），随后再 structuredClone
    //   一次只是把同一份数据拷第二遍。聊天到 242MB 时，多这一份就够把渲染进程顶到 OOM，
    //   而它拿到的已经是纯 JSON 结构，再 clone 不带来任何额外保证。
    const cloneForStorage = (value) => unwrapForStorage(value);
    // 2.8.84: 普通对象/数组/标量的“可存储性”由下面的指纹计算兜住，不必在克隆前再整树遍历一遍。
    // 大对象（世界书等）每启动一次省掉一次全量 storageContentKey；非普通原型的值仍走原校验路径，
    // 保证 class 实例/函数等依旧按原样抛 StorageDataError，而不是被克隆悄悄降级成普通对象。
    const isPlainStorable = (value) => {
        if (value === null) return true;
        const type = typeof value;
        if (type === 'string' || type === 'number' || type === 'boolean') return true;
        if (type !== 'object') return false;
        if (Array.isArray(value)) return true;
        const proto = Object.getPrototypeOf(value);
        return proto === Object.prototype || proto === null;
    };

    const storageKey = (name) => `${STORAGE_PREFIX}${name}`;
    const legacyStorageKey = (name) => `${LEGACY_STORAGE_PREFIX}${name}`;
    const scopedStorageKey = (name, id) => `${storageKey(name)}_${id}`;
    const legacyScopedStorageKey = (name, id) => `${legacyStorageKey(name)}_${id}`;

    // B1: requests can succeed before a transaction aborts. Only complete means committed.
    let storageWriteEpoch = 0;
    const storageActiveWrites = new Map();
    const storageWriteError = (name, message) => Object.assign(new Error(message), { name });
    const assertStorageWriteAllowed = (options = {}, epoch = storageWriteEpoch) => {
        if (options.signal?.aborted) throw storageWriteError('AbortError', '写入已取消');
        if (writesPaused && !options.force) throw storageWriteError('StoragePausedError', '存储恢复期间暂停写入');
        if (epoch !== storageWriteEpoch) throw storageWriteError('StorageConflictError', '存储维护代次已变化，请重新载入后再试');
        if (options.guard && options.guard() !== true) throw storageWriteError('StorageConflictError', '写入来源已变化，未提交旧数据');
    };
    const CHAT_PART_PREFIX = '__rp_chat__:';
    const CHAT_PART_BYTES = 4 * 1048576;
    const CHAT_PART_ROWS = 256;
    const MEMORY_PART_PREFIX = '__rp_mem__:';
    const MEMORY_PART_BYTES = 4 * 1048576;
    const chatVersions = new WeakMap();
    const memoryVersions = new WeakMap();
    const isChatKey = key => String(key).startsWith('rp_hub_chat_');
    const isPrivateChatKey = key => String(key).startsWith(CHAT_PART_PREFIX);
    const isChatDirectory = value => value?.rphubChat === 1;
    const chatPartKey = (directory, index) => CHAT_PART_PREFIX + directory.revision + ':' + index;
    const isMemoryBodyKey = key => typeof key === 'string' && key.startsWith(storageKey('classic_memories') + '_');
    const isPrivateMemoryKey = key => String(key).startsWith(MEMORY_PART_PREFIX);
    const isMemoryDirectory = value => value?.rphubMemory === 1;
    const memoryPartKey = (directory, index) => MEMORY_PART_PREFIX + directory.revision + ':' + index;
    const isChunkedBodyKey = key => isChatKey(key) || isMemoryBodyKey(key);
    const isPrivateChunkKey = key => isPrivateChatKey(key) || isPrivateMemoryKey(key);
    const removeChatParts = (store, key) => {
        const request = store.get(key);
        request.onsuccess = () => {
            const directory = request.result;
            if (isChatDirectory(directory)) {
                for (let i = 0; i < directory.parts; i++) store.delete(chatPartKey(directory, i));
            }
        };
    };
    const removeMemoryParts = (store, key) => {
        const request = store.get(key);
        request.onsuccess = () => {
            const directory = request.result;
            if (isMemoryDirectory(directory)) {
                for (let i = 0; i < directory.parts; i++) store.delete(memoryPartKey(directory, i));
            }
        };
    };

    // [rphub 2.9.052 / 2.9.137 / 2.9.151] 聊天与经典记忆共用块级增量写入（覆盖尾部增删与等长局部修改）。
    //   1) 分块大小改用零分配属性遍历估算，避免 cloneForStorage 生成新引用后对近百 MB 数据全量 JSON.stringify。
    //   2) 按 revision:seq 缓存已提交分块的只读快照，局部改动（展开思维链、单条编辑、分批回写向量）只重写实际变化的分块，
    //      未变化分块零序列化、零 IDB 写入、零原生文件桥同步。
    const CHAT_BASELINE_LIMIT = 8;
    const BASELINE_BYTES = 16 * 1048576; // 各自的上限；超大单份也不能挤破预算。
    const baselineBytes = new WeakMap();
    // 仅登记存储层私有的聊天分块。逐项核对通过后，未改动的块可沿用副本和大小。
    const detachedChatBytes = new WeakMap();
    const chatBaselineScopes = new WeakMap();
    const chatDirectoryBaselines = new Map();
    const memoryDirectoryBaselines = new Map();
    const rememberChunkBaseline = (baselines, checkDir, directory, groups, detached = false) => {
        if (!checkDir(directory) || !Array.isArray(groups)) return;
        const prefix = directory.revision + ':';
        for (const existingKey of [...baselines.keys()]) {
            if (existingKey.startsWith(prefix)) baselines.delete(existingKey);
        }
        const sizes = detached ? [] : null;
        let bytes = 0;
        for (const group of groups) {
            if (!Array.isArray(group)) return;
            const size = detachedChatBytes.get(group) ?? estimateStorableBytes(group);
            if (detached) sizes.push(size);
            bytes += size;
            if (bytes > BASELINE_BYTES) return;
        }
        let total = bytes;
        for (const cached of baselines.values()) total += baselineBytes.get(cached);
        while (baselines.size && (baselines.size >= CHAT_BASELINE_LIMIT || total > BASELINE_BYTES)) {
            const oldest = baselines.keys().next().value;
            total -= baselineBytes.get(baselines.get(oldest));
            baselines.delete(oldest);
        }
        const copy = detached ? groups.map((items, index) => {
            if (detachedChatBytes.has(items)) return items;
            const seen = new WeakMap();
            const rows = items.map(row => frozenChatRows.has(row) ? row : unwrapForStorage(row, seen));
            detachedChatBytes.set(rows, sizes[index]);
            return rows;
        }) : groups;
        baselineBytes.set(copy, bytes);
        baselines.set(prefix + (directory.seq || 0), copy);
        return copy;
    };
    const rememberChatBaseline = (key, directory, groups, detached) => {
        const saved = rememberChunkBaseline(chatDirectoryBaselines, isChatDirectory, directory, groups, detached);
        if (saved) chatBaselineScopes.set(saved, key);
    };
    const rememberMemoryBaseline = (directory, groups) => rememberChunkBaseline(memoryDirectoryBaselines, isMemoryDirectory, directory, groups);
    const estimateStorableBytes = (item, depth = 0) => {
        if (item === null || item === undefined) return 8;
        const type = typeof item;
        if (type === 'string') return item.length * 2 + 4;
        if (type === 'number' || type === 'boolean') return 16;
        if (type !== 'object' || depth > 64) return 32;
        if (Array.isArray(item)) {
            let sum = 16;
            for (let i = 0; i < item.length; i++) sum += estimateStorableBytes(item[i], depth + 1) + 2;
            return sum;
        }
        let sum = 16;
        const keys = Object.keys(item);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            const v = item[k];
            if (typeof v === 'function' || v === undefined) continue;
            sum += k.length * 2 + 6 + estimateStorableBytes(v, depth + 1);
        }
        return sum;
    };
    const chatSizeCache = new WeakMap();
    const chatMessageBytes = (message) => {
        if (!message || typeof message !== 'object') return 64;
        const uiBlocks = message.uiTemplateBlocks;
        const uiStamp = uiBlocks && typeof uiBlocks === 'object'
            ? ((Array.isArray(uiBlocks.top) ? uiBlocks.top.length : 0) + ':' + (Array.isArray(uiBlocks.bottom) ? uiBlocks.bottom.length : 0))
            : -1;
        const stamp = (typeof message.content === 'string' ? message.content.length : -1)
            + '|' + (typeof message.reasoning === 'string' ? message.reasoning.length : -1)
            + '|' + uiStamp
            + '|' + (message.avatar ? 1 : 0);
        const hit = chatSizeCache.get(message);
        if (hit && hit.stamp === stamp) return hit.bytes;
        const bytes = estimateStorableBytes(message) + 64;
        chatSizeCache.set(message, { stamp, bytes });
        return bytes;
    };
    const sameStorableValue = (left, right, depth = 0) => {
        if (Object.is(left, right)) return true;
        if (pendingChatPanels.has(left) || pendingChatPanels.has(right)) return false;
        if (depth > 64 || left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
        const leftArray = Array.isArray(left);
        if (leftArray !== Array.isArray(right)) return false;
        if (leftArray) {
            if (left.length !== right.length) return false;
            for (let i = 0; i < left.length; i++) {
                const lv = left[i] === undefined ? null : left[i];
                const rv = right[i] === undefined ? null : right[i];
                if (!sameStorableValue(lv, rv, depth + 1)) return false;
            }
            return true;
        }
        // 普通历史楼层字段与顺序通常相同。仍逐个比较，包括未识别的扩展字段。
        const leftKeys = Object.keys(left), rightKeys = Object.keys(right);
        let count = 0;
        for (let i = 0; i < leftKeys.length; i++) {
            const k = leftKeys[i], value = left[k];
            if (value === undefined || typeof value === 'function') continue;
            if (k !== rightKeys[i] && !Object.prototype.propertyIsEnumerable.call(right, k)) return false;
            if (!sameStorableValue(value, right[k], depth + 1)) return false;
            count++;
        }
        if (count === rightKeys.length) return true;
        for (const k of rightKeys) if (right[k] !== undefined && typeof right[k] !== 'function') count--;
        return count === 0;
    };
    const sameMessageSlice = (value, start, group) => {
        if (!Array.isArray(group) || start + group.length > value.length) return false;
        for (let i = 0; i < group.length; i++) {
            if (!sameStorableValue(value[start + i], group[i])) return false;
        }
        return true;
    };
    // 仅在逐字段一致时复用已提交的独立快照；编辑仍在发起保存这一刻脱离 Vue。
    // 复用前递归冻结，防止调用方经由返回值修改下一次比较使用的基线。
    const frozenChatRows = new WeakSet();
    const freezeChatRow = item => {
        if (!item || typeof item !== 'object' || frozenChatRows.has(item)) return item;
        frozenChatRows.add(item);
        for (const child of Object.values(item)) freezeChatRow(child);
        return Object.freeze(item);
    };
    const snapshotChatHistory = (scopeId, history) => {
        const key = scopedStorageKey('chat', scopeId);
        const raw = Vue.toRaw(history);
        if (Array.isArray(raw) && raw.some(panelRef)) {
            // 在队列前固定所有可变字段。只有只读页引用可以等到事务开始前再展开。
            const seen = new WeakMap();
            const pages = new Map();
            let view;
            for (let i = 0; i < raw.length; i++) {
                const row = raw[i];
                const ref = panelRef(row);
                if (!ref) continue;
                const slot = pendingChatPanels.get(ref);
                if (!slot.view || slot.key !== key || (view && slot.view !== view))
                    throw storageWriteError('StorageConflictError', '聊天面板来源已改变');
                view = slot.view;
                seen.set(Vue.toRaw(row.uiTemplateBlocks), ref);
                if (!pages.has(slot.part)) pages.set(slot.part, []);
                pages.get(slot.part).push({ slot, i, token: ref });
            }
            const payload = new Array(raw.length);
            seen.set(raw, payload);
            for (let i = 0; i < raw.length; i++) {
                const row = Vue.toRaw(raw[i]);
                const saved = view.snapshot?.[i];
                const token = panelRef(row);
                const current = token && row.uiTemplateBlocks !== token ? { ...row, uiTemplateBlocks: token } : row;
                if (saved && sameStorableValue(current, saved)) {
                    // 只有带引用的最外层会在写入事务内被填入面板。
                    const frozen = freezeChatRow(saved);
                    payload[i] = token ? { ...frozen } : frozen;
                } else payload[i] = unwrapForStorage(row, seen) ?? null;
            }
            chatPanelWrites.set(payload, { pages, view, version: view.version, raw });
            return payload;
        }
        let baseline;
        for (const saved of chatDirectoryBaselines.values()) if (chatBaselineScopes.get(saved) === key) baseline = saved;
        if (!baseline || !Array.isArray(history)) return cloneForStorage(history);
        const rows = Vue.toRaw(history), copy = new Array(rows.length);
        const seen = new WeakMap([[rows, copy]]);
        let index = 0;
        for (const group of baseline) {
            for (const saved of group) {
                if (index === rows.length) return copy;
                const row = Vue.toRaw(rows[index]);
                copy[index++] = sameStorableValue(row, saved) ? freezeChatRow(saved) : unwrapForStorage(row, seen) ?? null;
            }
        }
        while (index < rows.length) copy[index] = unwrapForStorage(rows[index++], seen) ?? null;
        return copy;
    };
    const chatIdOf = (message) => (message && typeof message === 'object'
        && typeof message.id === 'string' && message.id) || null;
    const chatEdgeOf = (messages) => (!Array.isArray(messages) || !messages.length)
        ? [null, null] : [chatIdOf(messages[0]), chatIdOf(messages[messages.length - 1])];
    const chunkChatMessages = (messages) => {
        const groups = [];
        let group = [], bytes = 0;
        for (const message of messages) {
            const size = chatMessageBytes(message);
            if (group.length && (group.length >= CHAT_PART_ROWS || bytes + size > CHAT_PART_BYTES)) {
                groups.push(group); group = []; bytes = 0;
            }
            group.push(message); bytes += size;
        }
        if (group.length) groups.push(group);
        return groups;
    };
    const chatDirectoryValid = (directory) => isChatDirectory(directory)
        && Number.isSafeInteger(directory.parts) && directory.parts >= 1
        && Number.isSafeInteger(directory.length) && directory.length >= 1
        && typeof directory.revision === 'string' && /^[a-f0-9]{32}$/.test(directory.revision);
    // 带 sizes/edge 的目录才谈得上「定位变化」；旧目录一律整份重写。
    const chatDirectoryIndexed = (directory) => chatDirectoryValid(directory)
        && Array.isArray(directory.sizes) && directory.sizes.length === directory.parts
        && Array.isArray(directory.edge) && directory.edge.length === directory.parts
        && directory.sizes.every(count => Number.isSafeInteger(count) && count >= 0)
        && directory.sizes.reduce((total, count) => total + count, 0) === directory.length;

    // Undefined slots are old/unknown. Carry only unchanged slots into a revised directory.
    // The flags are written in the same transaction as their chunk bodies.
    const indexBackupBinary = (directory, previous, parts) => {
        const hasBinary = window.RPBackupFormat?.hasBinary;
        if (!hasBinary) return;
        const flags = Array.from({ length: directory.parts }, (_, i) => previous?.backupBinary?.[i] ?? null);
        for (const { index, items } of parts) flags[index] = hasBinary(items);
        directory.backupBinary = flags;
    };

    const afterChatCommit = (store, publish) => {
        if (store.onChatCommit) store.onChatCommit(publish);
        else store.transaction.addEventListener('complete', publish, { once: true });
    };
    // 同一事务内通过请求回调续写，不在事务内等待计时器。只有独立保存走分批路径。
    const putChatParts = (store, key, value, directory, baseline, parts, previous = null) => {
        store.checkChatWrite?.();
        if (parts.some(part => part.items.some(panelRef)))
            throw storageWriteError('StorageDataError', '历史面板不完整，已停止写入');
        indexBackupBinary(directory, previous, parts);
        const publish = () => {
            chatVersions.set(value, directory);
            const windowed = chatPanelWrites.has(value);
            publishChatPanels(value, directory);
            if (baseline && !windowed) rememberChatBaseline(key, directory, baseline, true);
        };
        afterChatCommit(store, publish);
        if (!store.checkChatWrite || parts.length < 4) {
            for (const part of parts) store.put(part.items, chatPartKey(directory, part.index));
            return store.put(directory, key);
        }
        let cursor = 0;
        const advance = () => {
            try {
                store.checkChatWrite();
                if (cursor === parts.length) return store.put(directory, key);
                const part = parts[cursor++];
                store.put(part.items, chatPartKey(directory, part.index)).onsuccess = advance;
            } catch (error) { store.fail(error); }
        };
        return advance();
    };
    const writeChatFull = (store, key, value) => {
        if (value.some(panelRef)) throw storageWriteError('StorageDataError', '历史面板不完整，已停止写入');
        removeChatParts(store, key);
        const groups = chunkChatMessages(value);
        if (groups.length <= 1) {
            chatVersions.delete(value);
            afterChatCommit(store, () => publishChatPanels(value, null));
            return store.put(value, key);
        }
        const directory = {
            rphubChat: 1,
            revision: generateUUID().replace(/-/g, ''),
            seq: 1,
            parts: groups.length,
            length: value.length,
            sizes: groups.map(group => group.length),
            edge: groups.map(chatEdgeOf)
        };
        return putChatParts(store, key, value, directory, groups, groups.map((items, index) => ({ items, index })));
    };

    const checkChatPart = (items, count) => {
        if (!Array.isArray(items) || (count !== undefined && items.length !== count))
            throw storageWriteError('StorageDataError', '聊天存档分块不完整，已停止读取');
        for (let i = 0; i < items.length; i++) if (!Object.prototype.hasOwnProperty.call(items, i))
            throw storageWriteError('StorageDataError', '聊天存档条数不完整，已停止读取');
    };

    // 基线超预算或已被淘汰时，在同一事务内逐块核对。只保留与候选值共享消息的切片，
    // 不把旧正文再常驻一份；前块编辑与后块扩容/追加可以同时发生。
    const updateChatParts = (store, key, value, directory, checked = null) => {
        const cached = chatDirectoryBaselines.get(directory.revision + ':' + (directory.seq || 0));
        const groups = [], dirtyParts = [];
        let offset = 0, first = 0;
        const compare = items => {
            const count = directory.sizes[first];
            if (items) checkChatPart(items, count);
            if (checked?.has(first) ? checked.get(first) : sameMessageSlice(value, offset, items)) {
                groups.push(cached && items ? items : value.slice(offset, offset + count));
            } else {
                const slice = value.slice(offset, offset + count);
                if (count > 1 && slice.reduce((bytes, row) => bytes + chatMessageBytes(row), 0) > CHAT_PART_BYTES) return false;
                dirtyParts.push({ index: first, items: slice });
                groups.push(slice);
            }
            offset += count;
            first++;
            return true;
        };
        const finish = () => {
            store.checkChatWrite?.();
            const plan = { first, keep: offset, baseline: groups, dirtyParts };
            // 单块扩容、缩为普通数组时，重新切块的范围可能越过原来可跳读的页。
            if (checked && first < directory.parts && value.slice(first <= 1 ? 0 : offset).some(panelRef)) {
                return writeChatWithPanels(store, key, value, directory, chatPanelWrites.get(value), plan);
            }
            writeChatIncremental(store, key, value, directory, plan);
        };
        const advance = () => {
            while (first < directory.parts && offset + directory.sizes[first] <= value.length) {
                if (first === directory.parts - 1 && value.length > directory.length) break;
                if (cached || checked?.has(first)) {
                    if (!compare(cached?.[first])) break;
                    continue;
                }
                const request = store.get(chatPartKey(directory, first));
                request.onsuccess = () => {
                    try { if (compare(request.result)) advance(); else finish(); }
                    catch (error) { store.fail(error); }
                };
                return;
            }
            finish();
        };
        advance();
    };

    const writeChatIncremental = (store, key, value, directory, plan) => {
        if (plan.first === directory.parts) {
            if (plan.dirtyParts.length === 0) {
                chatVersions.set(value, directory);
                afterChatCommit(store, () => publishChatPanels(value, directory));
                return;
            }
            const nextGroups = plan.baseline;
            const nextEdge = directory.edge.slice();
            for (const dirty of plan.dirtyParts) {
                nextEdge[dirty.index] = chatEdgeOf(dirty.items);
            }
            const next = {
                rphubChat: 1,
                revision: directory.revision,
                seq: (directory.seq || 0) + 1,
                parts: directory.parts,
                length: value.length,
                sizes: directory.sizes,
                edge: nextEdge
            };
            return putChatParts(store, key, value, next, nextGroups, plan.dirtyParts, directory);
        }
        const first = plan.first;
        const groups = chunkChatMessages(value.slice(plan.keep));
        const parts = first + groups.length;
        if (parts <= 1) {
            // 退化成一个块：按旧格式直接存数组，顺手清掉残留块。
            if (value.some(panelRef)) throw storageWriteError('StorageDataError', '历史面板不完整，已停止写入');
            removeChatParts(store, key);
            chatVersions.delete(value);
            afterChatCommit(store, () => publishChatPanels(value, null));
            return store.put(value, key);
        }
        // 块数变少时把尾部多余的块删掉（revision 不变，key 也就没变）。
        for (let index = parts; index < directory.parts; index++) store.delete(chatPartKey(directory, index));
        const next = {
            rphubChat: 1,
            revision: directory.revision,
            seq: (directory.seq || 0) + 1,
            parts,
            length: value.length,
            sizes: directory.sizes.slice(0, first).concat(groups.map(group => group.length)),
            edge: directory.edge.slice(0, first).concat(groups.map(chatEdgeOf))
        };
        for (const dirty of plan.dirtyParts) next.edge[dirty.index] = chatEdgeOf(dirty.items);
        return putChatParts(store, key, value, next, plan.baseline.concat(groups),
            plan.dirtyParts.concat(groups.map((items, offset) => ({ items, index: first + offset }))), directory);
    };

    const memorySizeCache = new WeakMap();
    const memoryItemBytes = (memory) => {
        if (!memory || typeof memory !== 'object') return 64;
        const srcLen = Array.isArray(memory.sourceMemories) ? memory.sourceMemories.length : -1;
        const stamp = (typeof memory.summary === 'string' ? memory.summary.length : -1)
            + '|' + (typeof memory.embeddingQ === 'string' ? memory.embeddingQ.length : -1)
            + '|' + (typeof memory.sourceAssistantText === 'string' ? memory.sourceAssistantText.length : -1)
            + '|' + srcLen;
        const hit = memorySizeCache.get(memory);
        if (hit && hit.stamp === stamp) return hit.bytes;
        const bytes = estimateStorableBytes(memory) + 64;
        memorySizeCache.set(memory, { stamp, bytes });
        return bytes;
    };
    const chunkMemoryItems = (items) => {
        const groups = [];
        let group = [], bytes = 0;
        for (const item of items) {
            const size = memoryItemBytes(item);
            if (group.length && bytes + size > MEMORY_PART_BYTES) {
                groups.push(group); group = []; bytes = 0;
            }
            group.push(item); bytes += size;
        }
        if (group.length) groups.push(group);
        return groups;
    };
    const memoryDirectoryValid = (directory) => isMemoryDirectory(directory)
        && Number.isSafeInteger(directory.parts) && directory.parts >= 1
        && Number.isSafeInteger(directory.length) && directory.length >= 1
        && typeof directory.revision === 'string' && /^[a-f0-9]{32}$/.test(directory.revision);
    const memoryDirectoryIndexed = (directory) => memoryDirectoryValid(directory)
        && Array.isArray(directory.sizes) && directory.sizes.length === directory.parts
        && Array.isArray(directory.edge) && directory.edge.length === directory.parts
        && directory.sizes.every(count => Number.isSafeInteger(count) && count >= 0)
        && directory.sizes.reduce((total, count) => total + count, 0) === directory.length;
    const writeMemoryFull = (store, key, value) => {
        removeMemoryParts(store, key);
        const groups = chunkMemoryItems(value);
        if (groups.length <= 1) {
            memoryVersions.delete(value);
            return store.put(value, key);
        }
        const directory = {
            rphubMemory: 1,
            revision: generateUUID().replace(/-/g, ''),
            seq: 1,
            parts: groups.length,
            length: value.length,
            sizes: groups.map(group => group.length),
            edge: groups.map(chatEdgeOf)
        };
        indexBackupBinary(directory, null, groups.map((items, index) => ({ items, index })));
        groups.forEach((items, index) => store.put(items, memoryPartKey(directory, index)));
        memoryVersions.set(value, directory);
        store.transaction.addEventListener('complete', () => rememberMemoryBaseline(directory, groups), { once: true });
        return store.put(directory, key);
    };
    // 超限的旧分块不驻留全局缓存。提交期间可复用该操作自己持有的、经过 CAS 核对的只读基线。
    const activeMemoryWrites = new WeakMap();
    const planMemoryWrite = (directory, value) => {
        if (!memoryDirectoryIndexed(directory)) return null;
        let baseline = memoryDirectoryBaselines.get(directory.revision + ':' + (directory.seq || 0));
        const captured = activeMemoryWrites.get(value);
        if (captured?.data?.length === directory.length && sameStorableValue(captured.rawData, directory)) {
            let start = 0;
            baseline = directory.sizes.map(count => {
                const block = captured.data.slice(start, start + count);
                start += count;
                return block;
            });
        }
        if (baseline && baseline.length === directory.parts) {
            if (value.length === directory.length) {
                const dirtyParts = [];
                let offset = 0;
                for (let index = 0; index < directory.parts; index++) {
                    const count = directory.sizes[index];
                    if (!sameMessageSlice(value, offset, baseline[index])) {
                        const slice = value.slice(offset, offset + count);
                        let sliceBytes = 0;
                        for (let i = 0; i < slice.length; i++) sliceBytes += memoryItemBytes(slice[i]);
                        if (sliceBytes > MEMORY_PART_BYTES && slice.length > 1) {
                            return { mode: 'tail', first: index, keep: offset, baseline, dirtyParts };
                        }
                        dirtyParts.push({ index, items: slice });
                    }
                    offset += count;
                }
                return { mode: 'patch', dirtyParts, baseline };
            }
            let offset = 0;
            for (let index = 0; index < directory.parts; index++) {
                const count = directory.sizes[index];
                if (!sameMessageSlice(value, offset, baseline[index])) {
                    return { mode: 'tail', first: index, keep: offset, baseline };
                }
                offset += count;
            }
            if (offset === directory.length && value.length > directory.length) {
                const last = directory.parts - 1;
                return { mode: 'tail', first: last, keep: offset - directory.sizes[last], baseline };
            }
        }
        // 与聊天相同：没有可信基线时不能仅凭首尾 ID 复用中间内容。
        return null;
    };
    const writeMemoryIncremental = (store, key, value, directory, plan) => {
        if (plan.mode === 'patch') {
            if (plan.dirtyParts.length === 0) {
                memoryVersions.set(value, directory);
                return store.put(directory, key);
            }
            const nextGroups = plan.baseline.slice();
            const nextEdge = directory.edge.slice();
            for (const dirty of plan.dirtyParts) {
                nextGroups[dirty.index] = dirty.items;
                nextEdge[dirty.index] = chatEdgeOf(dirty.items);
                store.put(dirty.items, memoryPartKey(directory, dirty.index));
            }
            const next = {
                rphubMemory: 1,
                revision: directory.revision,
                seq: (directory.seq || 0) + 1,
                parts: directory.parts,
                length: value.length,
                sizes: directory.sizes,
                edge: nextEdge
            };
            indexBackupBinary(next, directory, plan.dirtyParts);
            memoryVersions.set(value, next);
            store.transaction.addEventListener('complete', () => rememberMemoryBaseline(next, nextGroups), { once: true });
            return store.put(next, key);
        }
        const first = plan.first;
        const groups = chunkMemoryItems(value.slice(plan.keep));
        const parts = first + groups.length;
        if (parts <= 1) {
            removeMemoryParts(store, key);
            memoryVersions.delete(value);
            return store.put(value, key);
        }
        for (let index = parts; index < directory.parts; index++) store.delete(memoryPartKey(directory, index));
        const next = {
            rphubMemory: 1,
            revision: directory.revision,
            seq: (directory.seq || 0) + 1,
            parts,
            length: value.length,
            sizes: directory.sizes.slice(0, first).concat(groups.map(group => group.length)),
            edge: directory.edge.slice(0, first).concat(groups.map(chatEdgeOf))
        };
        const prefix = plan.baseline.slice(0, first);
        // 后块扩容触发重切时，前面已定位的等长修改也必须随同提交。
        for (const dirty of plan.dirtyParts || []) {
            prefix[dirty.index] = dirty.items;
            next.edge[dirty.index] = chatEdgeOf(dirty.items);
            store.put(dirty.items, memoryPartKey(next, dirty.index));
        }
        indexBackupBinary(next, directory, (plan.dirtyParts || [])
            .concat(groups.map((items, offset) => ({ items, index: first + offset }))));
        groups.forEach((items, offset) => store.put(items, memoryPartKey(next, first + offset)));
        memoryVersions.set(value, next);
        store.transaction.addEventListener('complete', () => rememberMemoryBaseline(next, prefix.concat(groups)), { once: true });
        return store.put(next, key);
    };

    // 延迟面板的原件只能从保存事务里的同版本页取得，不能先查出旧页再盲写。
    // 比较完当前页即丢弃旧行；候选仅引用其只读面板，界面不因此常驻整份旧档。
    const writeChatWithPanels = (store, key, value, dir, pending, reflow = null) => {
        const { pages, version, view } = pending;
        if (!isChatDirectory(dir) || version !== dir.revision + ':' + (dir.seq || 0) || view.key !== key)
            throw storageWriteError('StorageConflictError', '聊天记录已变化，未覆盖新存档');
        const checked = new Map();
        if (!reflow) store.transaction.addEventListener('abort', () => {
            for (const entries of pages.values()) for (const { i, token } of entries) value[i].uiTemplateBlocks = token;
        }, { once: true });
        const required = [];
        const indexed = chatDirectoryIndexed(dir);
        for (const [part, entries] of pages) {
            const { base, size } = entries[0].slot;
            if (reflow) {
                if (entries.some(({ i, token }) => value[i].uiTemplateBlocks === token)) required.push([part, entries]);
                continue;
            }
            if (!store.needsMirrorRepair?.(key) && indexed && view.snapshot
                && (part !== dir.parts - 1 || value.length <= dir.length)
                && entries.every(({ i, slot }) => i === slot.index)
                && base + size <= view.snapshot.length
                && sameMessageSlice(value, base, view.snapshot.slice(base, base + size))
                && entries.every(({ i, token }) => view.snapshot[i].uiTemplateBlocks === token)) {
                checked.set(part, true);
            } else required.push([part, entries]);
        }
        const next = required[Symbol.iterator]();
        const advance = () => {
            store.checkChatWrite?.();
            const item = next.next();
            if (item.done) {
                if (reflow) return writeChatIncremental(store, key, value, dir, reflow);
                if (store.needsMirrorRepair?.(key) || !indexed) writeChatFull(store, key, value);
                else updateChatParts(store, key, value, dir, checked);
                return;
            }
            const [part, entries] = item.value;
            const request = store.get(chatPartKey(dir, part));
            request.onsuccess = () => {
                try {
                    const rows = request.result;
                    checkChatPart(rows, dir.sizes[part]);
                    const base = entries[0].slot.base;
                    for (const { slot, i, token } of entries) {
                        const blocks = rows[slot.index - base]?.uiTemplateBlocks;
                        if (!blocks || slot.version !== version || slot.key !== key || value[i].uiTemplateBlocks !== token)
                            throw storageWriteError('StorageDataError', '历史面板读取不完整，未写入');
                        value[i].uiTemplateBlocks = blocks;
                    }
                    checked.set(part, sameMessageSlice(value, base, rows));
                    advance();
                } catch (error) { store.fail(error); }
            };
        };
        advance();
    };
    const publishChatPanels = (value, dir) => {
        const pending = chatPanelWrites.get(value);
        if (!pending) return;
        const { view, pages } = pending;
        chatPanelWrites.delete(value);
        // 原生镜像在事务完成后仍使用候选对象；轻量基线只替换独立行，不能污染镜像。
        const light = value.slice();
        for (const entries of pages.values()) for (const { i, token, slot } of entries) {
            if (!dir && panelRef(slot.row) === token) Vue.reactive(slot.row).uiTemplateBlocks = value[i].uiTemplateBlocks;
            light[i] = { ...value[i], uiTemplateBlocks: token };
        }
        view.snapshot = dir && estimateStorableBytes(light) <= BASELINE_BYTES ? light : null;
        chatDisplayViews.set(pending.raw, view);
        view.version = dir && dir.revision + ':' + (dir.seq || 0);
        const ends = [];
        let offset = 0;
        if (dir) for (const count of dir.sizes) ends.push(offset += count);
        let part = 0;
        if (dir) for (const entries of pages.values()) for (const { slot, i } of entries) {
            while (part && ends[part - 1] > i) part--;
            while (ends[part] <= i) part++;
            Object.assign(slot, { part, index: i, version: view.version, base: ends[part - 1] || 0, size: dir.sizes[part] });
        }
    };

    // 聊天与经典记忆都可能接近或超过百 MB；目录与全部变化分块在同一事务提交。
    const putStoredRecord = (store, value, key) => {
        if (!Array.isArray(value) || (!isChatKey(key) && !isMemoryBodyKey(key))) return store.put(value, key);
        const chatMode = isChatKey(key);
        // 先读旧目录再决定走哪条路。onsuccess 里抛错不会自己中止事务，
        // 统一转给 store.fail（由 runStorageWriteTransaction 注入的 abortWith）。
        const request = store.get(key);
        request.onsuccess = () => {
            try {
                const directory = request.result;
                if (chatMode) {
                    const pending = chatPanelWrites.get(value);
                    if (pending) return writeChatWithPanels(store, key, value, directory, pending);
                    const repair = store.needsMirrorRepair?.(key) === true;
                    if (!repair && Array.isArray(directory) && sameStorableValue(directory, value)) return;
                    if (!repair && chatDirectoryIndexed(directory)) updateChatParts(store, key, value, directory);
                    else writeChatFull(store, key, value);
                } else {
                    const plan = store.needsMirrorRepair && mirrorNeedsRepair(key) ? null : planMemoryWrite(directory, value);
                    if (plan) writeMemoryIncremental(store, key, value, directory, plan);
                    else writeMemoryFull(store, key, value);
                }
            } catch (error) {
                if (typeof store.fail === 'function') store.fail(error);
                else throw error;
            }
        };
        return request;
    };
    const deleteStoredRecord = (store, key) => {
        if (isChatKey(key)) removeChatParts(store, key);
        else if (isMemoryBodyKey(key)) removeMemoryParts(store, key);
        return store.delete(key);
    };
    const storageComparisonKey = (key, value) => storageContentKey(
        isChatKey(key)
            ? (isChatDirectory(value) ? value : (Array.isArray(value) ? chatVersions.get(value) || value : value))
            : isMemoryBodyKey(key)
                ? (isMemoryDirectory(value) ? value : (Array.isArray(value) ? memoryVersions.get(value) || value : value))
                : value
    );

    // Keep only the last verified local edit per configuration key. A separate
    // connection's edit must not be overwritten by an unrelated settings save.
    const configKeys = new Set(['settings', 'presets', 'preset_groups', 'tavern_presets', 'worldinfo_settings', 'global_ui_templates',
        'regex', 'global_regex', 'worldinfo', 'global_worldinfo', 'active_tools', 'user', 'user_profiles',
        'memory_settings', 'active_profile_id', 'last_active_char'].map(storageKey));
    const configStamps = new WeakMap();
    const runStorageWriteTransaction = (targetDb, schedule, options = {}) => new Promise((resolve, reject) => {
        let transaction = null;
        let settled = false;
        let failure = null;
        let result;
        let onSignalAbort = null;
        const mirrors = new Map();
        const chatPublications = [];
        let mirrorRevision;
        const settle = (ok, value) => {
            if (settled) return;
            settled = true;
            if (transaction) storageActiveWrites.delete(transaction);
            if (onSignalAbort) options.signal?.removeEventListener('abort', onSignalAbort);
            if (ok) resolve(value); else reject(value);
        };
        const abortWith = (error) => {
            if (!failure) failure = error || storageWriteError('AbortError', '存储事务已中止');
            if (!transaction) { settle(false, failure); return; }
            // abort() can fail after commit has begun. Wait for the actual terminal event.
            try { transaction.abort(); } catch (_) { }
        };
        try {
            assertStorageWriteAllowed(options, options.writeEpoch);
            transaction = targetDb.transaction(['store'], 'readwrite');
            transaction.oncomplete = () => {
                storageActiveWrites.delete(transaction);
                // Update the chat view before the save promise resumes its caller.
                let publicationError;
                for (const publish of chatPublications) {
                    try { publish(); }
                    catch (error) { publicationError ||= error; }
                }
                let mirrorAccounted = false;
                const finishMirror = () => {
                    if (!mirrorRevision || mirrorAccounted) return false;
                    mirrorAccounted = true;
                    pendingMirrors = Math.max(0, pendingMirrors - 1);
                    return pendingMirrors === 0;
                };
                if (mirrorRevision) {
                    pendingMirrors++;
                    latestMirrorRevision = mirrorRevision;
                }
                Promise.resolve(mirrors.size ? window.RPLocalStore.saveBatch([...mirrors]) : undefined)
                    .then(() => {
                        noteMirrorSaved([...mirrors.keys()]);
                        if (finishMirror() && !mirrorFailed)
                            return window.RPLocalStore.saveRevision(latestMirrorRevision);
                    })
                    .then(() => {
                        if (publicationError) settle(false, Object.assign(publicationError, { committed: true }));
                        else settle(true, result);
                    },
                        error => {
                            finishMirror();
                            noteMirrorFailure([...mirrors.keys()], error);
                            // mirrorOnly：数据库已经存好，只差手机文件夹里的副本。界面据此单独提示、之后补写，
                            // 不把整次保存算作失败，否则空间一满连切卡都会被拦住。
                            settle(false, Object.assign(error, { committed: true, mirrorOnly: !publicationError }));
                        });
            };
            transaction.onabort = () => settle(false, failure || transaction.error || storageWriteError('AbortError', '存储事务已中止'));
            transaction.onerror = (event) => abortWith(event.target?.error || transaction.error || storageWriteError('UnknownError', '存储事务失败'));
            storageActiveWrites.set(transaction, abortWith);
            if (options.signal) {
                onSignalAbort = () => abortWith(storageWriteError('AbortError', '写入已取消'));
                options.signal.addEventListener('abort', onSignalAbort, { once: true });
                if (options.signal.aborted) { onSignalAbort(); return; }
            }
            const store = transaction.objectStore('store');
            store.fail = abortWith;
            store.onChatCommit = publish => { chatPublications.push(publish); };
            if (options.singleChatWrite) store.checkChatWrite = () => assertStorageWriteAllowed(options, options.writeEpoch);
            const mirror = targetDb === mainDb && options.mirror !== false && window.RPLocalStore?.available;
            if (mirror) {
                const put = store.put.bind(store), remove = store.delete.bind(store);
                store.needsMirrorRepair = key => options.force === true || mirrorNeedsRepair(key);
                const markMirror = () => {
                    if (mirrorRevision) return;
                    mirrorRevision = generateUUID();
                    put(mirrorRevision, LOCAL_MIRROR_KEY);
                };
                store.put = (value, key) => {
                    markMirror();
                    if (isChunkedBodyKey(key) || isPrivateChunkKey(key)) mirrors.set(key, value);
                    return put(value, key);
                };
                store.delete = key => {
                    markMirror();
                    if (isChunkedBodyKey(key) || isPrivateChunkKey(key)) mirrors.set(key, undefined);
                    return remove(key);
                };
            }
            // Track the physical put calls (including rewritten chat parts) in the same transaction.
            if ((targetDb === mainDb || targetDb === legacyDb) && window.RPRollingBackup?.tracksChanges()) {
                const rawPut = IDBObjectStore.prototype.put.bind(store);
                const rawDelete = IDBObjectStore.prototype.delete.bind(store);
                const put = store.put.bind(store), remove = store.delete.bind(store);
                let revision;
                const accepts = window.RPRollingBackup.storageKey;
                store.put = (value, key) => {
                    if (accepts(key)) rawPut(revision ||= generateUUID(), ROLLING_META + key);
                    return put(value, key);
                };
                store.delete = key => {
                    if (accepts(key)) rawDelete(ROLLING_META + key);
                    return remove(key);
                };
            }
            const changed = key => {
                initialReads.delete(key);
                pendingCardReads.delete(key);
                if (typeof key === 'string' && key.startsWith(CARD_RECORD_PREFIX)) forgetCardBody(key);
                // Also invalidate on direct writes/deletes outside the autosave path.
                configStamps.get(targetDb)?.delete(key);
            };
            result = schedule({
                get: key => store.get(key),
                fail: error => abortWith(error),
                put: (value, key) => {
                    changed(key);
                    if (key === 'rp_hub_characters' && Array.isArray(value)) window.RPLocalStore?.assignFolders(value);
                    // Chunked directories and changed parts are mirrored by the native store hooks above.
                    if (mirror && !isChunkedBodyKey(key) && !isPrivateChunkKey(key)) mirrors.set(key, cloneForStorage(value));
                    return putStoredRecord(store, value, key);
                },
                delete: key => {
                    changed(key);
                    if (mirror) mirrors.set(key, undefined);
                    return deleteStoredRecord(store, key);
                }
            }, transaction, abortWith);
            if (result && typeof result.then === 'function') throw storageWriteError('InvalidStateError', '存储事务内不允许异步准备');
        } catch (error) { abortWith(error); }
    });
    const acceptMirrorFailure = promise => promise.catch(error => {
        if (error?.mirrorOnly) return undefined;
        throw error;
    });
    const dbSetTo = (targetDb, key, value, options = {}) => {
        // Prepare the payload before opening the transaction; synchronous clone errors remain errors.
        let payload;
        try { payload = options.clone === false ? value : cloneForStorage(value); }
        catch (error) { return Promise.reject(error); }
        return runStorageWriteTransaction(targetDb, store => { store.put(payload, key); },
            isChatKey(key) ? { ...options, singleChatWrite: true } : options);
    };

    const dbSet = async (key, value, options = {}) => {
        if (key === storageKey('characters')) return saveCharacterLibrary(value, options);
        const memoryScope = memoryScopeFromKey(key);
        if (memoryScope !== null) return setMemoryWithState(memoryScope, value, options);
        if (String(key).startsWith(storageKey(MEMORY_STATE_NAME) + '_')) throw storageWriteError('MemoryProtocolError', '版本键不能单独覆盖');
        const writeEpoch = options.writeEpoch ?? storageWriteEpoch;
        assertStorageWriteAllowed(options, writeEpoch);
        const payload = options.clone === false ? value : cloneForStorage(value);
        const writeOptions = { ...options, clone: false, writeEpoch };
        if (!mainDb) await initDB();
        assertStorageWriteAllowed(writeOptions, writeEpoch);
        try {
            return await dbSetTo(mainDb, key, payload, writeOptions);
        } catch (error) {
            if (!isDatabaseClosingError(error)) throw error;
            // Reopen for subsequent operations. A blind retry could overwrite a newer value.
            await reopenAfterStorageError(error);
            assertStorageWriteAllowed(writeOptions, writeEpoch);
            if (typeof options.guard !== 'function') throw error;
            return dbSetTo(mainDb, key, payload, writeOptions);
        }
    };

    const dbGetFrom = async (targetDb, key, chatWindow) => (await readStoredValueSetFrom(targetDb, [key], { chatWindow }))[0].value;

    const dbGet = async (key, onPrivateRead, chatWindow) => {
        if (!mainDb || initPromise) await initDB();
        if (initialReads.has(key)) {
            const value = initialReads.get(key);
            initialReads.delete(key);
            return value;
        }
        const read = async () => {
            try { return await dbGetFrom(mainDb, key, chatWindow); }
            catch (error) {
                if (!isDatabaseClosingError(error)) throw error;
                await reopenAfterStorageError(error);
                return dbGetFrom(mainDb, key, chatWindow);
            }
        };
        if (!isPrivateCardKey(key)) return read();
        // Multiple embedded panels may request the full library together. Share only the
        // pending disk read (including large cover strings), never their mutable card objects.
        let pending = pendingCardReads.get(key);
        if (!pending) {
            pending = read().finally(() => {
                if (pendingCardReads.get(key) === pending) pendingCardReads.delete(key);
            });
            pendingCardReads.set(key, pending);
        }
        const snapshot = await pending;
        const copy = cloneForStorage(snapshot);
        if (onPrivateRead) onPrivateRead(snapshot, copy);
        return copy;
    };

    const dbGetWithLegacy = async (key, oldKey, options = {}) => {
        const memoryScope = memoryScopeFromKey(key);
        if (memoryScope !== null) {
            const state = await readMemoryState(memoryScope, options);
            return state.exists ? state.list : undefined;
        }
        const writeEpoch = storageWriteEpoch;
        const value = await dbGet(key, undefined, options.chatWindow);
        if (value !== undefined || !legacyDb) return value;
        const legacyValue = await dbGetFrom(legacyDb, oldKey);
        if (legacyValue === undefined || options.migrate === false) return legacyValue;
        const payload = cloneForStorage(legacyValue);
        let migratedValue = legacyValue;
        await runStorageWriteTransaction(mainDb, (store, transaction, abortWith) => {
            const request = store.get(key);
            request.onsuccess = () => {
                try {
                    assertStorageWriteAllowed({ writeEpoch }, writeEpoch);
                    if (request.result !== undefined) migratedValue = request.result;
                    else store.put(payload, key);
                } catch (error) { abortWith(error); }
            };
        }, { writeEpoch });
        return migratedValue;
    };

    const dbDeleteFrom = (targetDb, key, options = {}) => runStorageWriteTransaction(
        targetDb, store => { store.delete(key); }, options
    );

    const dbDeleteWithLegacy = async (key, oldKey, inputOptions = {}) => {
        const memoryScope = memoryScopeFromKey(key);
        if (memoryScope !== null) return deleteMemoryScope(memoryScope, inputOptions);
        if (String(key).startsWith(storageKey(MEMORY_STATE_NAME) + '_')) throw storageWriteError('MemoryProtocolError', '删除标记不得移除');
        const options = { ...inputOptions, writeEpoch: inputOptions.writeEpoch ?? storageWriteEpoch };
        assertStorageWriteAllowed(options, options.writeEpoch);
        if (!mainDb) await initDB();
        await dbDeleteFrom(mainDb, key, options);
        // Separate databases cannot be committed atomically; propagate a legacy-delete failure.
        if (legacyDb) await dbDeleteFrom(legacyDb, oldKey, options);
    };

    const readStorageKeys = (targetDb) => new Promise((resolve, reject) => {
        if (!targetDb) return resolve([]);
        const request = targetDb.transaction(['store'], 'readonly').objectStore('store').getAllKeys();
        request.onsuccess = () => resolve(request.result.map(String).filter(key => !key.startsWith(ROLLING_META)));
        request.onerror = () => reject(request.error);
    });

    const rollingRead = (db, requests, check) => new Promise((resolve, reject) => {
        const transaction = db.transaction('store');
        const pending = requests(transaction.objectStore('store'));
        transaction.onabort = () => reject(transaction.error || new Error('存档读取中断'));
        transaction.oncomplete = () => {
            try { resolve(check(...pending.map(request => request.result))); }
            catch (error) { reject(error); }
        };
    });
    const rollingInventory = async () => {
        if (!mainDb) throw new Error('主数据库尚未打开');
        const sources = [mainDb, legacyDb];
        const metadata = IDBKeyRange.bound(ROLLING_META, ROLLING_META + '\uffff');
        const groups = await Promise.all(sources.map((db, source) => db ? rollingRead(db, store => [
            store.getAllKeys(), store.getAllKeys(metadata), store.getAll(metadata), store.get(ROLLING_EPOCH)
        ], (keys, markers, values, epoch) => {
            const versions = new Map(markers.map((key, index) => [key.slice(ROLLING_META.length), values[index]]));
            return keys.filter(window.RPRollingBackup.storageKey).map(raw => ({
                raw, source, epoch, revision: versions.get(raw), key: raw.startsWith(LEGACY_STORAGE_PREFIX)
                    ? STORAGE_PREFIX + raw.slice(LEGACY_STORAGE_PREFIX.length) : raw
            }));
        }) : []));
        const result = new Map();
        for (const group of groups) {
            for (const record of group) {
                if (!result.has(record.key) || (result.get(record.key).source === record.source && record.raw === record.key))
                    result.set(record.key, { ...record, stamp: JSON.stringify([record.source, record.raw, record.epoch, record.revision]) });
            }
        }
        return result;
    };
    const readRollingRecord = record => rollingRead(record.source === 0 ? mainDb : legacyDb,
        store => [store.get(record.raw), store.get(ROLLING_META + record.raw), store.get(ROLLING_EPOCH)],
        (value, revision, epoch) => value === undefined || revision !== record.revision || epoch !== record.epoch
            ? { changed: true } : { value });

    const readRollingMoments = (readValue = false) => new Promise((resolve, reject) => {
        const absent = { exists: false };
        const request = indexedDB.open('sf_moments_db');
        let missing = false;
        request.onupgradeneeded = () => { missing = true; request.transaction.abort(); };
        request.onerror = () => missing ? resolve(absent) : reject(request.error);
        request.onblocked = () => reject(new Error('名场面手记正在被占用'));
        request.onsuccess = () => {
            const db = request.result;
            try {
                if (!db.objectStoreNames.contains('moments')) { resolve(absent); return; }
                const table = db.transaction('moments').objectStore('moments');
                const item = readValue ? table.get('list') : table.count('list');
                const revision = table.get(ROLLING_EPOCH);
                table.transaction.oncomplete = () => resolve({ exists: readValue ? item.result !== undefined : item.result > 0,
                    revision: revision.result, value: readValue ? item.result : undefined });
                table.transaction.onabort = () => reject(table.transaction.error || new Error('名场面手记读取中断'));
            } catch (error) { reject(error); }
            finally { db.close(); }
        };
    });

    const getStorageLogicalKey = (key) => {
        const value = String(key || '');
        if (value.startsWith(STORAGE_PREFIX)) return value.slice(STORAGE_PREFIX.length);
        if (value.startsWith(LEGACY_STORAGE_PREFIX)) return value.slice(LEGACY_STORAGE_PREFIX.length);
        return value;
    };

    const CARD_RECORD_PREFIX = '__rp_card__:';
    const CARD_IMAGE_PREFIX = '__rp_card_image__:';
    const cardRecordKey = (prefix, card) => prefix + (card.rphubCardRevision ? card.rphubCardRevision + ':' : '') + card.uuid;
    const isPrivateCardKey = key => key.startsWith(CARD_RECORD_PREFIX) || key.startsWith(CARD_IMAGE_PREFIX);
    const hasLargeCardImage = card => typeof card.avatar === 'string' && card.avatar.startsWith('data:') && card.avatar.length >= 65536;
    const isCharacterDirectory = value => value?.rphubCardLibrary === 1 && Array.isArray(value.cards);
    const isCharacterStub = card => card?.rphubCardStub === 1;
    const characterPreviews = new WeakMap();
    const characterPreviewUpgrades = new Map();
    let characterWriteQueue = Promise.resolve();
    // Only editing sessions retain a comparison baseline. Never serve reads from it:
    // exports and newly selected cards must still see lost records or external changes.
    const CARD_BASELINE_BYTES = 4 * 1024 * 1024;
    const cardBodyBaselines = new Map();
    const exportOnlyCards = new WeakSet();
    let cardBaselineBytes = 0;
    const forgetCardBody = key => {
        const old = cardBodyBaselines.get(key);
        if (!old) return;
        cardBaselineBytes -= old.bytes;
        cardBodyBaselines.delete(key);
    };
    // Directory activity is overlaid on load, so moving a card does not change its body.
    // 最近几次生成用时只用来估算等待时间，跟着下一次真正的改动一起存就够了。
    const comparableCardBody = ({ favoriteAt, lastPlayedAt, rphubDirectoryActivityOrder, recentGenerationTimes, ...body }) => body;
    const rememberCardBody = (key, source, record, epoch) => {
        if (storageWriteEpoch !== epoch || writesPaused || mirrorNeedsRepair(key)) return;
        forgetCardBody(key);
        const bytes = estimateStorableBytes(record);
        if (bytes > CARD_BASELINE_BYTES) return;
        while (cardBodyBaselines.size >= 8 || cardBaselineBytes + bytes > CARD_BASELINE_BYTES)
            forgetCardBody(cardBodyBaselines.keys().next().value);
        // The budget's slots must not keep a switched-away card or its snapshot alive.
        const bySource = new WeakMap([[source, comparableCardBody(record)]]);
        cardBodyBaselines.set(key, { bySource, bytes, epoch });
        cardBaselineBytes += bytes;
    };
    const characterMetadata = ['uuid', 'name', 'importedName', 'storageFolder', 'createdAt', 'favoriteAt', 'lastPlayedAt', 'rphubDirectoryActivityOrder'];
    const CHARACTER_PREVIEW_MAX_EDGE = 1280;
    const characterPreview = async card => {
        const source = typeof card.avatar === 'string' ? card.avatar : '';
        const cached = characterPreviews.get(card);
        if (cached && cached.source === source && cached.edge === CHARACTER_PREVIEW_MAX_EDGE) return cached.preview;
        const preview = !source.startsWith('data:') || source.length < 65536 ? source : await new Promise(resolve => {
            const image = new Image();
            image.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    const scale = Math.min(1, CHARACTER_PREVIEW_MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
                    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                    const context = canvas.getContext('2d');
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/webp', 0.92));
                } catch (_) { resolve(''); }
            };
            image.onerror = () => resolve('');
            image.src = source;
        });
        characterPreviews.set(card, { source, preview, edge: CHARACTER_PREVIEW_MAX_EDGE });
        return preview;
    };
    const toCharacterStub = async source => {
        const card = Vue.toRaw(source);
        if (isCharacterStub(card)) return cloneForStorage(card);
        return {
            ...Object.fromEntries(characterMetadata.filter(key => card[key] !== undefined).map(key => [key, card[key]])),
            ...(characterPreviews.get(card)?.revision ? { rphubCardRevision: characterPreviews.get(card).revision } : {}),
            rphubCardStub: 1, avatar: await characterPreview(card), previewEdge: CHARACTER_PREVIEW_MAX_EDGE,
            description: card.description || '',
            worldInfoNames: (card.worldInfo || []).map(entry => entry.comment),
            regexNames: (card.regexScripts || []).map(script => script.name || script.scriptName)
        };
    };
    const checkRecordMissing = (store, transaction, key, checked) => {
        const request = transaction.objectStore('store').count(key);
        request.onsuccess = () => {
            try { checked(request.result === 0); }
            catch (error) { store.fail(error); }
        };
    };
    async function restoreLocalCardDirectory(db, cards, count, beforePublish) {
        const directoryKey = 'rp_hub_characters';
        const writeWhileMissing = write => runStorageWriteTransaction(db, (store, transaction) => {
            checkRecordMissing(store, transaction, directoryKey, missing => {
                if (!missing) throw storageWriteError('StorageConflictError', '角色卡目录已更新，请重新载入');
                write(store);
            });
        }, LOCAL_RECOVERY_WRITE);
        let revision;
        let resuming = false;
        await runStorageWriteTransaction(db, store => {
            const pending = store.get(LOCAL_RECOVERY_KEY);
            pending.onsuccess = () => {
                try {
                    resuming = typeof pending.result === 'string' && !!pending.result;
                    revision = resuming ? pending.result : generateUUID().replace(/-/g, '');
                    if (!resuming) store.put(revision, LOCAL_RECOVERY_KEY);
                } catch (error) { store.fail(error); }
            };
        }, LOCAL_RECOVERY_WRITE);
        const directory = { rphubCardLibrary: 1, cards: [] };
        const ids = new Set();
        const retainedKeys = new Set();
        reportStorageBoot('恢复角色卡', 0, count);
        for (const card of cards) {
            if (isCharacterStub(card) || ids.has(card.uuid))
                throw storageWriteError('StorageDataError', '本机副本的角色卡内容不完整或标识重复');
            ids.add(card.uuid);
            const summary = { ...await toCharacterStub(card), rphubCardRevision: revision };
            if (card.avatar?.rphubCoverMissing === 1) summary.rphubCoverMissing = 1;
            const bodyKey = cardRecordKey(CARD_RECORD_PREFIX, summary);
            const imageKey = cardRecordKey(CARD_IMAGE_PREFIX, summary);
            retainedKeys.add(bodyKey);
            await writeWhileMissing(store => {
                if (hasLargeCardImage(card)) {
                    store.put({ uuid: card.uuid, storageFolder: card.storageFolder, avatar: card.avatar }, imageKey);
                    retainedKeys.add(imageKey);
                    card.avatar = { rphubCardImage: 1 };
                }
                store.put(card, bodyKey);
            });
            directory.cards.push(summary);
            reportStorageBoot('恢复角色卡', directory.cards.length, count);
        }
        await beforePublish(directory);
        const abandoned = resuming ? (await readStorageKeys(db)).filter(key => !retainedKeys.has(key)
            && (key.startsWith(CARD_RECORD_PREFIX + revision + ':') || key.startsWith(CARD_IMAGE_PREFIX + revision + ':'))) : [];
        // 中断时沿用现有准备记录，等角色卡和关联存档全部恢复后才发布目录。
        reportStorageBoot('提交角色卡目录');
        await writeWhileMissing(store => {
            if (directory.cards.length) store.put(directory, directoryKey);
            store.delete(LOCAL_RECOVERY_KEY);
            for (const key of abandoned) store.delete(key);
        });
        if (directory.cards.length) initialReads.set(directoryKey, directory);
        return directory.cards.length;
    }
    // [2.9.220] 备份导出时允许封面缺失：一颗坏卡不该让整次导出失败。
    // 本机恢复时已标记缺封面的卡也可继续打开，取回原文件后仍优先显示原图。
    // 磁盘上的封面是 JSON 字符串（local-files.js 用 JSON.stringify(avatar) 写入）。
    const readCoverFromDisk = card => {
        try {
            const bridge = window.RPLocalFiles;
            const folder = card?.storageFolder;
            if (!bridge?.readText || !folder) return '';
            const envelope = JSON.parse(bridge.readText('角色卡数据/' + folder + '/封面数据.json'));
            if (!envelope?.ok || typeof envelope.value !== 'string') return '';
            const raw = JSON.parse(envelope.value);
            return typeof raw === 'string' && raw ? raw : '';
        } catch (_) { return ''; }
    };

    const readCharacter = async (card, options = {}) => {
        if (!isCharacterStub(card)) return card;
        const key = cardRecordKey(CARD_RECORD_PREFIX, card);
        const epoch = storageWriteEpoch;
        const value = await dbGet(key, options.forSession ? (record, copy) => {
            if (record && record.uuid === card.uuid && !isCharacterStub(record)) rememberCardBody(key, copy, record, epoch);
        } : null);
        if (!value || value.uuid !== card.uuid || isCharacterStub(value))
            throw storageWriteError('StorageDataError', '角色卡内容缺失，已保留当前会话，请从备份恢复');
        let imageSaved = value.avatar?.rphubCardImage === 1;
        if (imageSaved && !options.omitCover) {
            const image = await dbGet(cardRecordKey(CARD_IMAGE_PREFIX, card));
            if (image?.uuid !== card.uuid || typeof image.avatar !== 'string') {
                imageSaved = false;
                // [2.9.221] IndexedDB 里的封面记录可能因为渲染进程崩溃时写入中断而丢掉，
                // 但磁盘上的 封面数据.json 往往还在 —— 先回退读盘，别直接判缺。
                const fromDisk = readCoverFromDisk(card);
                if (fromDisk) {
                    value.avatar = fromDisk;
                } else if (options.allowMissingCover || value.avatar.rphubCoverMissing === 1) {
                    options.onMissingCover?.(card.uuid);
                    if (options.allowMissingCover) console.warn('备份导出跳过缺失封面:', card.uuid);
                    value.avatar = '';
                } else {
                    throw storageWriteError('StorageDataError', '角色卡封面缺失，请从备份恢复');
                }
            } else value.avatar = image.avatar;
        }
        // Directory edits (for example favorites) never replace the full card body.
        characterMetadata.forEach(key => {
            if (Object.prototype.hasOwnProperty.call(card, key)) value[key] = card[key];
            else delete value[key];
        });
        // Read-only projections for JSON and template export never carry image data.
        if (options.omitCover) {
            delete value.avatar;
            exportOnlyCards.add(value);
            return value;
        }
        characterPreviews.set(value, { source: value.avatar || '', preview: card.avatar || '', imageSaved,
            edge: card.previewEdge || 256, revision: card.rphubCardRevision });
        return value;
    };
    const saveCharacterLibrary = (list, inputOptions = {}) => {
        if (!Array.isArray(list)) return Promise.reject(storageWriteError('StorageDataError', '角色卡集合必须是数组'));
        const options = { ...inputOptions, writeEpoch: inputOptions.writeEpoch ?? storageWriteEpoch };
        const sources = list.filter(Boolean).map(card => Vue.toRaw(card));
        if (sources.some(card => exportOnlyCards.has(card)))
            return Promise.reject(storageWriteError('StorageDataError', '导出用的角色卡未加载封面，不能用于覆盖原卡'));
        const payload = sources.map(card => unwrapForStorage(card));
        const task = async () => {
            assertStorageWriteAllowed(options, options.writeEpoch);
            if (!mainDb) await initDB();
            const previous = await dbGet('rp_hub_characters');
            const previousCards = isCharacterDirectory(previous) ? previous.cards : [];
            const previousById = new Map(previousCards.map(card => [card.uuid, card]));
            const previousKeys = isCharacterDirectory(previous)
                ? previousCards.flatMap(card => [cardRecordKey(CARD_RECORD_PREFIX, card), cardRecordKey(CARD_IMAGE_PREFIX, card)])
                : (await readStorageKeys(mainDb)).filter(isPrivateCardKey);
            const ids = new Set();
            payload.forEach(card => {
                if (!card.uuid) card.uuid = generateUUID();
                if (ids.has(card.uuid)) throw storageWriteError('StorageDataError', '角色卡标识重复，未执行保存');
                ids.add(card.uuid);
            });
            window.RPLocalStore?.assignFolders(payload);
            const summaries = await Promise.all(payload.map(async (card, index) => {
                const saved = previousById.get(card.uuid);
                if (isCharacterStub(card)) {
                    if (!saved) throw storageWriteError('StorageDataError', '角色卡目录已变化，请重新载入');
                    // Already detached at enqueue time. Do not copy every directory row twice.
                    if (saved.previewEdge > (card.previewEdge || 0)) {
                        card.avatar = saved.avatar;
                        card.previewEdge = saved.previewEdge;
                    }
                    if (saved.rphubCardRevision) card.rphubCardRevision = saved.rphubCardRevision;
                    if (saved.rphubCoverMissing === 1) card.rphubCoverMissing = 1;
                    else delete card.rphubCoverMissing;
                    return card;
                }
                const preview = characterPreviews.get(sources[index]);
                if (preview) characterPreviews.set(card, preview);
                const summary = await toCharacterStub(card);
                if (saved?.rphubCardRevision) summary.rphubCardRevision = saved.rphubCardRevision;
                if (saved?.rphubCoverMissing === 1 && !card.avatar) summary.rphubCoverMissing = 1;
                return summary;
            }));
            const retainedKeys = new Set(summaries.flatMap(card =>
                [cardRecordKey(CARD_RECORD_PREFIX, card), cardRecordKey(CARD_IMAGE_PREFIX, card)]));
            const directory = isCharacterDirectory(previous) ? { ...previous, cards: summaries } : { rphubCardLibrary: 1, cards: summaries };
            const directoryChanged = !sameStorableValue(previous, directory);
            const bodies = payload.map((card, index) => {
                if (isCharacterStub(card)) return null;
                if (summaries[index].rphubCoverMissing === 1)
                    return { ...card, avatar: { rphubCardImage: 1, rphubCoverMissing: 1 } };
                if (hasLargeCardImage(card)) return { ...card, avatar: { rphubCardImage: 1 } };
                return card;
            });
            const perform = () => runStorageWriteTransaction(mainDb, (store, transaction, abortWith) => {
                const request = store.get('rp_hub_characters');
                request.onsuccess = () => {
                    try {
                        assertStorageWriteAllowed(options, options.writeEpoch);
                        // A restore or another page must not be replaced by an older directory.
                        if (!sameStorableValue(request.result, previous))
                            throw storageWriteError('StorageConflictError', '角色卡目录已更新，请重新载入');
                        // A missing record must be repaired even when the UI still matches
                        // the last successful write. Count keys without loading whole bodies.
                        const putIfMissing = (key, value) => {
                            const check = transaction.objectStore('store').count(key);
                            check.onsuccess = () => {
                                if (check.result) return;
                                try {
                                    assertStorageWriteAllowed(options, options.writeEpoch);
                                    store.put(value, key);
                                } catch (error) { abortWith(error); }
                            };
                        };
                        payload.forEach((card, index) => {
                            if (isCharacterStub(card)) return;
                            const bodyKey = cardRecordKey(CARD_RECORD_PREFIX, summaries[index]);
                            const imageKey = cardRecordKey(CARD_IMAGE_PREFIX, summaries[index]);
                            const baseline = cardBodyBaselines.get(bodyKey);
                            const snapshot = baseline?.bySource.get(sources[index]);
                            const sameBody = snapshot && !options.force && !mirrorNeedsRepair(bodyKey) && previousById.has(card.uuid)
                                && baseline.epoch === options.writeEpoch
                                && sameStorableValue(snapshot, comparableCardBody(bodies[index]));
                            if (hasLargeCardImage(card)) {
                                const saved = characterPreviews.get(sources[index]);
                                const image = { uuid: card.uuid, storageFolder: card.storageFolder, avatar: card.avatar };
                                if (!saved?.imageSaved || saved.source !== card.avatar || mirrorNeedsRepair(imageKey)
                                    || previousById.get(card.uuid)?.storageFolder !== card.storageFolder) store.put(image, imageKey);
                                else putIfMissing(imageKey, image);
                            } else if (!sameBody && summaries[index].rphubCoverMissing !== 1) store.delete(imageKey);
                            if (sameBody) putIfMissing(bodyKey, bodies[index]);
                            else store.put(bodies[index], bodyKey);
                        });
                        previousKeys.forEach(key => {
                            if (!retainedKeys.has(key)) store.delete(key);
                        });
                        if (directoryChanged) store.put(directory, 'rp_hub_characters');
                    } catch (error) { abortWith(error); }
                };
            }, options);
            try { await acceptMirrorFailure(perform()); }
            catch (error) {
                if (!isDatabaseClosingError(error)) throw error;
                await reopenAfterStorageError(error);
                await acceptMirrorFailure(perform());
            }
            sources.forEach((source, index) => {
                if (summaries[index]?.uuid && !source.uuid) source.uuid = summaries[index].uuid;
                if (summaries[index]?.storageFolder && source.storageFolder !== summaries[index].storageFolder) {
                    source.storageFolder = summaries[index].storageFolder;
                }
                if (summaries[index]?.importedName && !source.importedName) {
                    source.importedName = summaries[index].importedName;
                }
                if (bodies[index]) rememberCardBody(cardRecordKey(CARD_RECORD_PREFIX, summaries[index]), source, bodies[index], options.writeEpoch);
                if (!isCharacterStub(source)) characterPreviews.set(source, {
                    source: payload[index].avatar || '', preview: summaries[index].avatar,
                    imageSaved: hasLargeCardImage(payload[index]), edge: summaries[index].previewEdge,
                    revision: summaries[index].rphubCardRevision
                });
            });
            return summaries;
        };
        const pending = characterWriteQueue.then(task, task);
        characterWriteQueue = pending.catch(() => {});
        return pending;
    };
    // 只更新目录索引及其镜像，不重写卡体和封面。
    const touchCharacterLastPlayed = (uuid, timestamp, directoryOrder) => {
        const cleanUuid = String(uuid || '').trim();
        const ts = Number(timestamp);
        if (!cleanUuid || !Number.isFinite(ts) || ts <= 0) return Promise.resolve(false);
        const hasOrder = Number.isSafeInteger(directoryOrder) && directoryOrder > 0;
        const options = { writeEpoch: storageWriteEpoch };
        const task = async () => {
            assertStorageWriteAllowed(options, options.writeEpoch);
            if (!mainDb) await initDB();
            const perform = () => runStorageWriteTransaction(mainDb, (store, transaction, abortWith) => {
                const request = store.get('rp_hub_characters');
                request.onsuccess = () => {
                    try {
                        assertStorageWriteAllowed(options, options.writeEpoch);
                        const current = request.result;
                        if (!isCharacterDirectory(current)) return;
                        const idx = current.cards.findIndex(card => card?.uuid === cleanUuid);
                        if (idx < 0) return;
                        const card = current.cards[idx];
                        if (Number(card.lastPlayedAt) === ts && (!hasOrder || card.rphubDirectoryActivityOrder === directoryOrder)) return;
                        const nextCards = current.cards.slice();
                        nextCards[idx] = { ...card, lastPlayedAt: ts, ...(hasOrder ? { rphubDirectoryActivityOrder: directoryOrder } : {}) };
                        store.put({ ...current, cards: nextCards }, 'rp_hub_characters');
                    } catch (error) { abortWith(error); }
                };
            }, options);
            try { await acceptMirrorFailure(perform()); return true; }
            catch (error) {
                if (!isDatabaseClosingError(error)) throw error;
                await reopenAfterStorageError(error);
                await acceptMirrorFailure(perform());
                return true;
            }
        };
        const pending = characterWriteQueue.then(task, task);
        characterWriteQueue = pending.catch(() => {});
        return pending;
    };
    const readCharacterDirectory = async () => {
        const value = await dbGetWithLegacy(storageKey('characters'), legacyStorageKey('characters'));
        if (value === undefined) return [];
        if (isCharacterDirectory(value)) return value.cards;
        if (!Array.isArray(value)) throw storageWriteError('StorageDataError', '角色卡目录损坏，未执行覆盖');
        const paused = writesPaused;
        const baseLimits = window.RPStreamImport.profile('fast');
        const limits = window.RPStreamImportLimits?.(baseLimits) || baseLimits;
        const session = await window.RPStreamImport.stageEntries([{ key: 'rp_hub_characters', value }], { limits });
        let recoveryRequired = false;
        try {
            await window.RPStreamImport.apply(session, { beforeApply: async () => {}, restoreValue: item => item });
        } catch (error) {
            recoveryRequired = error.recoveryRequired;
            throw error;
        } finally {
            if (!recoveryRequired) {
                window.RPHubStorage.setWritesPaused(paused);
                window.RPLocalStore?.setWebWritesPaused(paused);
            }
        }
        return (await dbGet('rp_hub_characters')).cards;
    };
    const refreshCharacterPreview = uuid => {
        if (characterPreviewUpgrades.has(uuid)) return characterPreviewUpgrades.get(uuid);
        const refresh = async () => {
            const options = { writeEpoch: storageWriteEpoch };
            assertStorageWriteAllowed(options, options.writeEpoch);
            if (!mainDb) await initDB();
            const directory = await dbGet('rp_hub_characters');
            if (!isCharacterDirectory(directory)) return '';
            const index = directory.cards.findIndex(card => card.uuid === uuid);
            if (index < 0) return '';
            const stub = directory.cards[index];
            if (stub.previewEdge >= CHARACTER_PREVIEW_MAX_EDGE) return stub.avatar || '';
            let avatar = (await dbGet(cardRecordKey(CARD_IMAGE_PREFIX, stub)))?.avatar;
            if (typeof avatar !== 'string') {
                const record = await dbGet(cardRecordKey(CARD_RECORD_PREFIX, stub));
                if (!record || isCharacterStub(record)) return '';
                avatar = record.avatar?.rphubCardImage === 1 ? '' : record.avatar;
            }
            if (typeof avatar !== 'string' || !avatar.startsWith('data:')) return '';
            const preview = await characterPreview({ avatar });
            if (!preview) return '';
            const next = cloneForStorage(directory);
            next.cards[index].avatar = preview;
            next.cards[index].previewEdge = CHARACTER_PREVIEW_MAX_EDGE;
            const perform = () => runStorageWriteTransaction(mainDb, (store, transaction, abortWith) => {
                const request = store.get('rp_hub_characters');
                request.onsuccess = () => {
                    try {
                        assertStorageWriteAllowed(options, options.writeEpoch);
                        if (!sameStorableValue(request.result, directory))
                            throw storageWriteError('StorageConflictError', '角色卡目录已更新，封面预览未覆盖新内容');
                        store.put(next, 'rp_hub_characters');
                    } catch (error) { abortWith(error); }
                };
            }, options);
            try { await acceptMirrorFailure(perform()); }
            catch (error) {
                if (!isDatabaseClosingError(error)) throw error;
                await reopenAfterStorageError(error);
                await acceptMirrorFailure(perform());
            }
            return preview;
        };
        const task = characterWriteQueue.then(refresh, refresh).finally(() => characterPreviewUpgrades.delete(uuid));
        characterWriteQueue = task.catch(() => {});
        characterPreviewUpgrades.set(uuid, task);
        return task;
    };
    const expandStorageEntry = async entry => {
        if (entry.key === storageKey('characters') && isCharacterDirectory(entry.value)) {
            // Legacy callers require the entire array, but there is no need to hold
            // a pending DB request and an extra mutable copy for every card at once.
            const cards = entry.value.cards;
            const value = [];
            for (let i = 0; i < cards.length; i += 2)
                value.push(...await Promise.all(cards.slice(i, i + 2).map(card => readCharacter(card))));
            return { key: entry.key, value };
        }
        return entry;
    };
    // Each entry gets its own read transaction: awaiting a card read cannot expire a cursor.
    async function* iterateStoredEntries(targetDb, expand = true, includeKey = () => true, { backupParts = false, onRead = () => {} } = {}) {
        for (const key of await readStorageKeys(targetDb)) {
            if (isPrivateCardKey(key) || isPrivateChunkKey(key) || key === LOCAL_MIRROR_KEY
                || key === LOCAL_RECOVERY_KEY || !includeKey(key)) continue;
            onRead({ key, part: null });
            if (backupParts && !expand && (isChatKey(key) || isMemoryBodyKey(key))) {
                const head=(await readStoredValueSetFrom(targetDb,[key],{verifyOnly:true}))[0];
                const dir=head.value, chat=isChatKey(key);
                if(!(chat?isChatDirectory(dir):isMemoryDirectory(dir))){yield head;continue;}
                // Bound the live working set to one part. Reject changes across read transactions.
                const stamp=storageContentKey(dir);
                const readParts=async function*(){
                    let count=0;
                    for(let i=0;i<dir.parts;i++){
                        onRead({key,part:i,parts:dir.parts});
                        const k=(chat?chatPartKey:memoryPartKey)(dir,i);
                        const [meta,part]=await readStoredValueSetFrom(targetDb,[key,k],{rawHeader:true});
                        if(storageContentKey(meta.value)!==stamp)throw Error('备份中存档发生变化，请暂停对话后重试');
                        const group=part.value;
                        if(!Array.isArray(group)||(dir.sizes&&group.length!==dir.sizes[i]))throw Error('备份分块不完整');
                        for(let j=0;j<group.length;j++)if(!Object.prototype.hasOwnProperty.call(group,j))throw Error('备份分块有缺项');
                        count+=group.length;yield group;
                    }
                    if(count!==dir.length)throw Error('备份条数不完整');
                };
                const backupPlain = Array.isArray(dir.backupBinary) && dir.backupBinary.length === dir.parts
                    && Array.from(dir.backupBinary).every(flag => flag === false);
                yield { key, backupParts: readParts, backupPlain };
                continue;
            }
            const entry = { key, value: await dbGetFrom(targetDb, key) };
            yield expand ? await expandStorageEntry(entry) : entry;
        }
    }
    const eachStoredEntry = async (targetDb, onEntry, shouldStop) => {
        for await (const entry of iterateStoredEntries(targetDb)) {
            if (shouldStop?.()) return;
            await onEntry(entry);
        }
    };

    // B1 storage CAS primitives. Callers must capture expected values when intent is created.
    // This layer neither invents a current revision for an old payload nor publishes UI state.
    // [rphub 2.9.151] 零大字符串分配的结构化指纹（取代递归构造嵌套数组 + 6581 万字 JSON.stringify）：
    //   96.33 MB 记忆树原来每次算指纹都要分配 ~150 MB 临时堆并生成 131 MB 双字节字符串，是补录/生成后 OOM 的主因之一。
    //   现保持完全相同的深层类型/非法数值/循环引用/普通原型校验，对长字符串用有界缓存、对普通对象与数组用属性浅邮票缓存。
    const immutableFingerprints = new WeakMap();
    const mutableNodeStamps = new WeakMap();
    const STRING_HASH_CACHE_LIMIT = 24576;
    const STRING_HASH_CACHE_BYTES = 4 * 1048576;
    let stringHashBytes = 0;
    const longStringHashes = new Map();
    const hashContentString = (s) => {
        const len = s.length;
        if (len <= 32) return 'l:' + len.toString(36) + ':' + s;
        if (len > 64) {
            const cached = longStringHashes.get(s);
            if (cached !== undefined) return cached;
        }
        let h1 = (0x811c9dc5 ^ len) | 0;
        let h2 = (0x9e3779b9 ^ len) | 0;
        let h3 = (0x85ebca6b ^ len) | 0;
        let i = 0;
        const end = len - 1;
        for (; i < end; i += 2) {
            const w = s.charCodeAt(i) | (s.charCodeAt(i + 1) << 16);
            h1 = Math.imul(h1 ^ w, 0x01000193);
            h2 = Math.imul(h2 ^ ((w >>> 11) | (w << 21)), 0x85ebca6b);
            h3 = (Math.imul(h3 + w, 0xc2b2ae35) ^ (h1 >>> 13)) | 0;
        }
        if (i < len) {
            const c = s.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 0x01000193);
            h2 = Math.imul(h2 ^ c, 0x85ebca6b);
            h3 = (Math.imul(h3 + c, 0xc2b2ae35) ^ (h1 >>> 13)) | 0;
        }
        const fp = 's:' + (h1 >>> 0).toString(36) + ':' + (h2 >>> 0).toString(36) + ':' + (h3 >>> 0).toString(36) + ':' + len.toString(36);
        const weight = len * 2 + 160;
        if (len > 64 && weight <= STRING_HASH_CACHE_BYTES / 4) {
            while (longStringHashes.size >= STRING_HASH_CACHE_LIMIT || stringHashBytes + weight > STRING_HASH_CACHE_BYTES) {
                const oldest = longStringHashes.keys().next().value;
                stringHashBytes -= oldest.length * 2 + 160;
                longStringHashes.delete(oldest);
            }
            longStringHashes.set(s, fp);
            stringHashBytes += weight;
        }
        return fp;
    };
    const mixDigestString = (acc, text) => {
        let h1 = acc[0], h2 = acc[1], h3 = acc[2];
        const len = text.length;
        h1 = Math.imul(h1 ^ len, 0x01000193);
        h2 = Math.imul(h2 ^ len, 0x85ebca6b);
        for (let i = 0; i < len; i++) {
            const c = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 0x01000193);
            h2 = Math.imul(h2 ^ ((c << 7) | (c >>> 9)), 0x85ebca6b);
            h3 = (Math.imul(h3 + c, 0xc2b2ae35) ^ (h1 >>> 13)) | 0;
        }
        acc[0] = h1; acc[1] = h2; acc[2] = h3;
    };
    const storageContentKey = (value) => {
        if (value !== null && typeof value === 'object' && immutableFingerprints.has(value)) {
            return immutableFingerprints.get(value);
        }
        const ancestors = new Set();
        const encode = (item, depth) => {
            if (depth > 256) throw storageWriteError('StorageDataError', '存储结构过深，未执行写入');
            if (item === undefined) return 'u';
            if (item === null) return 'n';
            const type = typeof item;
            if (type === 'boolean') return item ? 'b1' : 'b0';
            if (type === 'string') return hashContentString(item);
            if (type === 'number') {
                if (!Number.isFinite(item)) throw storageWriteError('StorageDataError', '存储包含非法数值');
                return Object.is(item, -0) ? 'd:-0' : 'd:' + item;
            }
            if (type !== 'object' || ancestors.has(item)) throw storageWriteError('StorageDataError', '存储包含循环或不支持的数据');
            if (immutableFingerprints.has(item)) return immutableFingerprints.get(item);
            const isArr = Array.isArray(item);
            const proto = Object.getPrototypeOf(item);
            if (!isArr && proto !== Object.prototype && proto !== null) throw storageWriteError('StorageDataError', '存储内容必须是普通对象或数组');
            ancestors.add(item);
            try {
                const prev = mutableNodeStamps.get(item);
                if (isArr) {
                    const len = item.length;
                    if (prev && prev.isArr && prev.vals.length === len) {
                        let same = true;
                        for (let i = 0; i < len; i++) {
                            const v = item[i];
                            if (v !== null && typeof v === 'object') {
                                if (encode(v, depth + 1) !== prev.vals[i]) { same = false; break; }
                            } else if (!prev.raw[i] || !Object.is(v, prev.vals[i])) {
                                same = false; break;
                            }
                        }
                        if (same) return prev.fp;
                    }
                    const vals = new Array(len), raw = new Array(len);
                    const acc = [(0x243f6a88 ^ len) | 0, (0x85a308d3 ^ len) | 0, (0x13198a2e ^ len) | 0];
                    for (let i = 0; i < len; i++) {
                        const v = item[i];
                        const sub = encode(v, depth + 1);
                        if (v !== null && typeof v === 'object') { vals[i] = sub; raw[i] = false; }
                        else { vals[i] = v; raw[i] = true; }
                        acc[0] = Math.imul(acc[0] ^ (i + 1), 0x01000193);
                        acc[1] = Math.imul(acc[1] ^ (i + 1), 0x85ebca6b);
                        mixDigestString(acc, sub);
                    }
                    const fp = 'a:' + (acc[0] >>> 0).toString(36) + ':' + (acc[1] >>> 0).toString(36) + ':' + (acc[2] >>> 0).toString(36) + ':' + len.toString(36);
                    mutableNodeStamps.set(item, { isArr: true, vals, raw, fp });
                    return fp;
                }
                const keys = Object.keys(item).sort();
                const klen = keys.length;
                if (prev && !prev.isArr && prev.keys.length === klen) {
                    let same = true;
                    for (let i = 0; i < klen; i++) {
                        if (prev.keys[i] !== keys[i]) { same = false; break; }
                    }
                    if (same) {
                        for (let i = 0; i < klen; i++) {
                            const v = item[keys[i]];
                            if (v !== null && typeof v === 'object') {
                                if (encode(v, depth + 1) !== prev.vals[i]) { same = false; break; }
                            } else if (!prev.raw[i] || !Object.is(v, prev.vals[i])) {
                                same = false; break;
                            }
                        }
                        if (same) return prev.fp;
                    }
                }
                const vals = new Array(klen), raw = new Array(klen);
                const acc = [(0x03707344 ^ klen) | 0, (0xa4093822 ^ klen) | 0, (0x299f31d0 ^ klen) | 0];
                for (let i = 0; i < klen; i++) {
                    const k = keys[i], v = item[k];
                    const sub = encode(v, depth + 1);
                    if (v !== null && typeof v === 'object') { vals[i] = sub; raw[i] = false; }
                    else { vals[i] = v; raw[i] = true; }
                    mixDigestString(acc, k);
                    mixDigestString(acc, sub);
                }
                const fp = 'o:' + (acc[0] >>> 0).toString(36) + ':' + (acc[1] >>> 0).toString(36) + ':' + (acc[2] >>> 0).toString(36) + ':' + klen.toString(36);
                mutableNodeStamps.set(item, { isArr: false, keys, vals, raw, fp });
                return fp;
            } finally {
                ancestors.delete(item);
            }
        };
        return encode(value, 0);
    };
    const sealImmutableFingerprint = (value) => {
        const fp = storageContentKey(value);
        if (value !== null && typeof value === 'object') immutableFingerprints.set(value, fp);
        return fp;
    };
    // 在目录所在的只读事务内续读。按需路径只读与 [start, end) 相交的块；
    // 完整会话也从尾页开始，单次只挂一个正文请求，最后一次性公布已校验的数组。
    const readChatParts = (store, key, dir, range, windowSize, done, fail) => {
        if (dir.sizes !== undefined && (!Array.isArray(dir.sizes) || dir.sizes.length !== dir.parts
            || !dir.sizes.every(n => Number.isSafeInteger(n) && n > 0)
            || dir.sizes.reduce((n, size) => n + size, 0) !== dir.length))
            throw storageWriteError('StorageDataError', '聊天存档分块索引损坏，已停止读取');
        const version = dir.revision + ':' + (dir.seq || 0);
        if (range?.expected != null && range.expected !== version)
            throw storageWriteError('StorageConflictError', '聊天记录已更新，请重新读取');
        const { start, end } = chatRangeBounds(dir.length, range);
        const value = new Array(end - start);
        const groups = range ? null : new Array(dir.parts);
        let deferred = false;
        let part = dir.parts, offset = dir.length;
        const advance = () => {
            while (part && offset > start) {
                const index = --part;
                const size = dir.sizes?.[index];
                if (size && offset - size >= end) { offset -= size; continue; }
                const request = store.get(chatPartKey(dir, index));
                request.onsuccess = () => {
                    try {
                        const rows = request.result;
                        checkChatPart(rows, size);
                        const base = offset - rows.length;
                        if (base < 0) throw storageWriteError('StorageDataError', '聊天存档条数不完整，已停止读取');
                        for (let i = Math.max(start, base); i < Math.min(end, offset); i++) {
                            const row = rows[i - base];
                            // 保留全文、角色、图片和所有扩展。仅常规会话窗口可省略旧楼的大型面板；
                            // 导出、分支、迁移、通用数据库读取始终拿完整原件。
                            const blocks = row?.uiTemplateBlocks;
                            if (windowSize && size && i < dir.length - windowSize && row?.role === 'assistant'
                                && (blocks?.top?.length || blocks?.bottom?.length) && estimateStorableBytes(blocks) >= 32768) {
                                const token = freezeChatRow({ top: blocks.top?.length ? [null] : [], bottom: blocks.bottom?.length ? [null] : [] });
                                pendingChatPanels.set(token, { key, version, base, size, part: index, index: i, length: dir.length, row });
                                row.uiTemplateBlocks = token;
                                deferred = true;
                            }
                            value[i - start] = row;
                        }
                        if (groups) groups[index] = rows;
                        offset = base;
                        advance();
                    } catch (error) { fail(error); }
                };
                return;
            }
            if (offset > start || (!dir.sizes && start === 0 && part))
                throw storageWriteError('StorageDataError', '聊天存档条数不完整，已停止读取');
            if (groups) {
                chatVersions.set(value, dir);
                if (!deferred) rememberChatBaseline(key, dir, groups, true);
            }
            done({ key, value, start, total: dir.length, version });
        };
        advance();
    };
    const chatRangeBounds = (length, range) => {
        if (!range) return { start: 0, end: length };
        const end = Math.min(length, range.before ?? length);
        if (range.start === undefined) return { start: Math.max(0, end - range.limit), end };
        const start = Math.min(end, range.start);
        return { start, end: Math.min(end, start + range.limit) };
    };
    const readStoredValueSetFrom = (targetDb, keys, { verifyOnly = false, backupParts = false, rawHeader = false, chatRange, chatWindow } = {}) => {
        const names = [...keys];
        if (!names.length || names.some(key => typeof key !== 'string' || !key) || new Set(names).size !== names.length) {
            throw storageWriteError('StorageDataError', '读取键必须非空且不重复');
        }
        return new Promise((resolve, reject) => {
            let transaction = null, failure = null, finished = false;
            const records = new Array(names.length);
            const finish = (ok, value) => {
                if (finished) return;
                finished = true;
                if (ok) resolve(value); else reject(value);
            };
            try {
                transaction = targetDb.transaction(['store'], 'readonly');
                transaction.oncomplete = () => failure ? finish(false, failure) : finish(true, records);
                transaction.onabort = () => finish(false, failure || transaction.error || storageWriteError('AbortError', '读取事务已中止'));
                transaction.onerror = event => {
                    // 主动中止后，其他待处理的分块请求会收到 AbortError；保留导致中止的首个错误。
                    failure ||= event.target?.error || transaction.error || storageWriteError('UnknownError', '读取事务失败');
                    try { transaction.abort(); } catch (_) { finish(false, failure); }
                };
                const store = transaction.objectStore('store');
                names.forEach((key, index) => {
                    const request = store.get(key);
                    request.onsuccess = () => {
                        const directory = request.result;
                        const chatChunked = isChatKey(key) && isChatDirectory(directory);
                        const memChunked = !chatChunked && isMemoryBodyKey(key) && isMemoryDirectory(directory);
                        if (rawHeader || (!chatChunked && !memChunked)) {
                            records[index] = { key, value: directory };
                            return;
                        }
                        const label = chatChunked ? '聊天存档' : '记忆存档';
                        const partKeyFn = chatChunked ? chatPartKey : memoryPartKey;
                        if (!Number.isSafeInteger(directory.parts) || directory.parts < 1
                            || !Number.isSafeInteger(directory.length) || directory.length < 1
                            || !/^[a-f0-9]{32}$/.test(directory.revision)) {
                            failure = storageWriteError('StorageDataError', `${label}目录损坏，已停止读取`);
                            transaction.abort();
                            return;
                        }
                        // [rphub 2.9.137 / 2.9.151] 事务提交后的核对只验证目录与各分块键在库中真实存在，
                        //   不再把近百 MB 的全部分块正文反序列化拉回内存再丢弃。
                        if (verifyOnly) {
                            let remaining = directory.parts;
                            for (let part = 0; part < directory.parts; part++) {
                                const checkReq = store.count(partKeyFn(directory, part));
                                checkReq.onsuccess = () => {
                                    if (checkReq.result !== 1) {
                                        failure = storageWriteError('StorageDataError', `${label}分块不完整，已停止读取`);
                                        transaction.abort();
                                        return;
                                    }
                                    if (--remaining) return;
                                    records[index] = { key, value: directory };
                                };
                            }
                            return;
                        }
                        if (chatChunked && !backupParts) {
                            const fail = error => { failure = error; transaction.abort(); };
                            try {
                                readChatParts(store, key, directory, chatRange, chatWindow, record => {
                                    records[index] = chatRange ? record : { key, value: record.value };
                                }, fail);
                            } catch (error) { fail(error); }
                            return;
                        }
                        const parts = new Array(directory.parts);
                        let remaining = directory.parts;
                        for (let part = 0; part < directory.parts; part++) {
                            const chunk = store.get(partKeyFn(directory, part));
                            chunk.onsuccess = () => {
                                if (!Array.isArray(chunk.result)) {
                                    failure = storageWriteError('StorageDataError', `${label}分块不完整，已停止读取`);
                                    transaction.abort();
                                    return;
                                }
                                parts[part] = chunk.result;
                                if (--remaining) return;
                                // 导出也在同一只读事务取齐并验数，但不创建编辑基线、不挤出活跃聊天。
                                if (backupParts) {
                                    const incomplete = parts.some((group, i) => {
                                        if (directory.sizes && group.length !== directory.sizes[i]) return true;
                                        for (let j = 0; j < group.length; j++) if (!Object.prototype.hasOwnProperty.call(group, j)) return true;
                                        return false;
                                    });
                                    if (incomplete || parts.reduce((sum, group) => sum + group.length, 0) !== directory.length) {
                                        failure = storageWriteError('StorageDataError', `${label}条数不完整，已停止读取`);
                                        transaction.abort();
                                        return;
                                    }
                                    records[index] = { key, backupParts: parts };
                                    return;
                                }
                                const value = parts.flat();
                                if (value.length !== directory.length) {
                                    failure = storageWriteError('StorageDataError', `${label}条数不完整，已停止读取`);
                                    transaction.abort();
                                    return;
                                }
                                memoryVersions.set(value, directory);
                                rememberMemoryBaseline(directory, parts);
                                records[index] = { key, value };
                            };
                        }
                    };
                });
            } catch (error) {
                failure = error;
                if (transaction) { try { transaction.abort(); } catch (_) { finish(false, error); } }
                else finish(false, error);
            }
        });
    };
    const readChatPage = async (scopeId, { before, start, limit = 20, expected } = {}) => {
        if (![before, start, limit].every(n => n === undefined || (Number.isSafeInteger(n) && n >= 0)) || !limit)
            throw storageWriteError('StorageDataError', '聊天读取范围无效');
        if (!mainDb || initPromise) await initDB();
        const key = scopedStorageKey('chat', scopeId);
        const [record] = await readStoredValueSetFrom(mainDb, [key], { chatRange: { start, before, limit, expected } });
        if (record.version) return record;
        if (expected != null) throw storageWriteError('StorageConflictError', '聊天记录已更新，请重新读取');
        const rows = record.value === undefined && legacyDb
            ? await dbGetWithLegacy(key, legacyScopedStorageKey('chat', scopeId)) : record.value;
        if (rows === undefined) return { key, value: undefined, total: 0, start: 0, version: null };
        if (!Array.isArray(rows)) throw storageWriteError('StorageDataError', '聊天记录格式无效');
        const bounds = chatRangeBounds(rows.length, { start, before, limit });
        return { key, value: rows.slice(bounds.start, bounds.end), total: rows.length, start: bounds.start, version: null };
    };
    // 大面板单独按页恢复。只读回翻离开窗口后释放；真实编辑则先补齐保存意图中的
    // 原件，再进入既有的完整事务。切卡/写错作用域/旧 revision 一律不拼接。
    const bindChatDisplay = (scopeId, history) => {
        const row = history.find(panelRef);
        if (!row) return history;
        const { key, version, length } = pendingChatPanels.get(panelRef(row));
        if (key !== scopedStorageKey('chat', scopeId)) throw storageWriteError('StorageConflictError', '聊天作用域已改变');
        const view = { key, version, snapshot: null };
        for (const entry of history) {
            const slot = pendingChatPanels.get(panelRef(entry));
            if (slot) slot.view = view;
        }
        if (history.length === length && estimateStorableBytes(history) <= BASELINE_BYTES) {
            view.snapshot = snapshotChatHistory(scopeId, history);
            chatPanelWrites.delete(view.snapshot);
        }
        chatDisplayViews.set(history, view);
        return history;
    };
    const refreshQueuedChatPanels = snapshot => {
        const pending = chatPanelWrites.get(snapshot);
        if (!pending) return;
        const { view, raw, pages } = pending;
        const { version } = view;
        if (!version || pending.version === version || chatDisplayViews.get(raw) !== view) return;

        // Only a commit from this view can move these slots. The transaction still checks the stored version.
        const refreshed = new Map();
        for (const entries of pages.values()) for (const entry of entries) {
            const { slot } = entry;
            if (slot.view !== view || slot.version !== version) return;
            if (!refreshed.has(slot.part)) refreshed.set(slot.part, []);
            refreshed.get(slot.part).push(entry);
        }
        pending.pages = refreshed;
        pending.version = version;
    };
    const chatViewUnchanged = (history, snapshot, scopeId) => {
        const view = chatDisplayViews.get(Vue.toRaw(history));
        if (!view?.snapshot || mirrorNeedsRepair(scopedStorageKey('chat', scopeId)) || !sameStorableValue(view.snapshot, snapshot)) return false;
        // 外形相同的两个延迟面板也不是同一个引用。
        return snapshot.every((row, i) => panelRef(row) === panelRef(view.snapshot[i]));
    };
    const verifyChatView = async (scopeId, history) => {
        const view = chatDisplayViews.get(Vue.toRaw(history));
        const key = scopedStorageKey('chat', scopeId);
        const epoch = storageWriteEpoch;
        const [{ value }] = await readStoredVerificationSet([key]);
        if (!view || view.key !== key || epoch !== storageWriteEpoch || !isChatDirectory(value)
            || view.version !== value.revision + ':' + (value.seq || 0))
            throw storageWriteError('StorageConflictError', '聊天记录已变化，未覆盖新存档');
    };
    const resolveChatPanels = async (scopeId, history, window = null) => {
        const raw = Vue.toRaw(history), pages = new Map();
        if (window && !chatDisplayViews.has(raw)) {
            const ref = panelRef(raw.find(panelRef));
            if (!ref) return;
            chatDisplayViews.set(raw, pendingChatPanels.get(ref).view);
        }
        const view = window && chatDisplayViews.get(raw);
        if (window && view?.key !== scopedStorageKey('chat', scopeId)) return;
        const openedVersion = view?.version;
        // 仅本视图成功发布的保存会更新 view.version。读取可能排在它的写事务之后；
        // 分块边界也可能移动，必须按新位置重组仍在屏幕上的页。外部改写和导出不重试。
        const republished = () => window && window.current() && chatDisplayViews.get(raw) === view
            && view.version !== openedVersion;
        for (let i = 0; i < raw.length; i++) {
            const row = Vue.toRaw(raw[i]), token = panelRef(row);
            if (!token) continue;
            const slot = pendingChatPanels.get(token);
            if (slot.key !== scopedStorageKey('chat', scopeId)) throw storageWriteError('StorageConflictError', '聊天作用域已改变');
            if (window && (i < window.start || i >= window.end)) {
                if (visibleChatPanels.has(row.uiTemplateBlocks)) {
                    window.release(row);
                    history[i].uiTemplateBlocks = token;
                }
                continue;
            }
            if (window && row.uiTemplateBlocks !== token) continue;
            if (!pages.has(slot.base)) pages.set(slot.base, []);
            pages.get(slot.base).push({ slot, token, row, i });
        }
        for (const [base, entries] of pages) {
            const { size, version } = entries[0].slot;
            if (window && !window.current()) return;
            let page;
            try {
                page = await readChatPage(scopeId, { start: base, limit: size, expected: version });
            } catch (error) {
                if (error?.name === 'StorageConflictError' && republished()) return resolveChatPanels(scopeId, history, window);
                throw error;
            }
            if (window && !window.current()) return;
            if (republished()) return resolveChatPanels(scopeId, history, window);
            for (const { slot, token, row, i } of entries) {
                const blocks = page.value[slot.index - base]?.uiTemplateBlocks;
                if (!blocks || slot.version !== version) throw storageWriteError('StorageDataError', '聊天面板不完整，请重新读取');
                if (window) {
                    if (Vue.toRaw(history[i]) !== row || row.uiTemplateBlocks !== token) continue;
                    visibleChatPanels.set(blocks, token);
                    history[i].uiTemplateBlocks = freezeChatRow(blocks);
                } else {
                    row.uiTemplateBlocks = blocks;
                }
            }
        }
        return pages.size > 0;
    };
    // [rphub 2.9.051] 只读聊天目录。
    //   commitConversationState 需要的只有两样东西：现有条数、以及做 CAS 基线用的值。
    //   这两样都在目录对象里（{rphubChat:1, revision, parts, length}）。此前为了它们调用
    //   readStoredValueSet，把整份历史（实测 242MB / 3099 条）连同 parts.flat() 读回内存 ——
    //   删一条消息的峰值因此多出 242MB，是「卡死 → 重载 → 对话还在」的直接成因之一。
    const readChatBaseline = async (key) => {
        if (!mainDb) await initDB();
        const raw = await readOne(mainDb, key);
        if (raw === undefined) return { value: undefined, length: 0, directory: null };
        if (isChatKey(key) && isChatDirectory(raw)) {
            if (!Number.isSafeInteger(raw.parts) || raw.parts < 1
                || !Number.isSafeInteger(raw.length) || raw.length < 1
                || !/^[a-f0-9]{32}$/.test(raw.revision)) {
                throw storageWriteError('StorageDataError', '聊天存档目录损坏，已停止读取');
            }
            return { value: raw, length: raw.length, directory: raw };
        }
        // 未分块的旧格式（条数少、整体不到一块）本身就是数组，直接给长度即可。
        return { value: raw, length: Array.isArray(raw) ? raw.length : 0, directory: null };
    };
    // Background results can update an existing row without borrowing a chat view or
    // rewriting the whole branch. Read and check the row in the write transaction.
    const patchStoredChatRow = async (scopeId, index, update, options) => {
        if (!scopeId || !Number.isSafeInteger(index) || index < 0) return false;
        if (!mainDb) await initDB();
        const key = scopedStorageKey('chat', scopeId);
        let changed = false;
        await runStorageWriteTransaction(mainDb, (store, tx, fail) => {
            const apply = (rows, at, write) => {
                try {
                    assertStorageWriteAllowed(options, options.writeEpoch);
                    const updated = rows[at] && update(rows[at]);
                    if (!updated) return;
                    rows[at] = updated;
                    write(rows);
                    changed = true;
                } catch (error) { fail(error); }
            };
            const header = store.get(key);
            header.onsuccess = () => {
                try {
                    const dir = header.result;
                    if (Array.isArray(dir)) return apply(dir, index, rows => store.put(rows, key));
                    if (!isChatDirectory(dir)) return;
                    if (!chatDirectoryValid(dir)) throw storageWriteError('StorageDataError', '聊天存档目录损坏，已停止写入');
                    if (index >= dir.length) return;
                    if (!chatDirectoryIndexed(dir)) {
                        // Older directories have no part sizes; retain their normal read/write path.
                        return readChatParts(tx.objectStore('store'), key, dir, null, null,
                            ({ value }) => apply(value, index, rows => store.put(rows, key)), fail);
                    }
                    let part = 0, offset = index;
                    while (offset >= dir.sizes[part]) offset -= dir.sizes[part++];
                    const partKey = chatPartKey(dir, part);
                    const read = store.get(partKey);
                    read.onsuccess = () => {
                        try {
                            checkChatPart(read.result, dir.sizes[part]);
                            apply(read.result, offset, rows => {
                                // Image references do not change row IDs or binary attachments.
                                store.put(rows, partKey);
                                store.put({ ...dir, seq: (dir.seq || 0) + 1 }, key);
                            });
                        } catch (error) { fail(error); }
                    };
                } catch (error) { fail(error); }
            };
        }, options);
        return changed;
    };
    const readStoredValueSet = async (keys) => {
        if (!mainDb) await initDB();
        return readStoredValueSetFrom(mainDb, keys);
    };
    const readStoredVerificationSet = async (keys) => {
        if (!mainDb) await initDB();
        return readStoredValueSetFrom(mainDb, keys, { verifyOnly: true });
    };
    const compareAndWriteStoredValues = async (command = {}) => {
        const writeEpoch = command.writeEpoch ?? storageWriteEpoch;
        let committed = false;
        let expected, changes, options;
        try {
            options = {guard: command.guard, signal: command.signal, writeEpoch};
            assertStorageWriteAllowed(options, writeEpoch);
            if (!Array.isArray(command.expected) || !command.expected.length || !Array.isArray(command.changes)) {
                throw storageWriteError('StorageDataError', '提交必须携带意图起点的完整基线');
            }
            // Clone and fingerprint before the first await, never borrow a mutable UI reference.
            expected = command.expected.map(item => {
                if (!item || typeof item.key !== 'string' || !item.key) throw storageWriteError('StorageDataError', '提交基线键无效');
                return {key: item.key, fingerprint: storageComparisonKey(item.key, item.value)};
            });
            const names = new Set(expected.map(item => item.key));
            if (names.size !== expected.length) throw storageWriteError('StorageDataError', '提交基线键重复');
            changes = command.changes.map(item => {
                if (item && (memoryScopeFromKey(item.key) !== null || String(item.key).startsWith(storageKey(MEMORY_STATE_NAME) + '_'))
                    && command.memoryPermit !== memoryProtocolPermit) throw storageWriteError('MemoryProtocolError', '记忆比较写入必须经过版本协议');
                if (!item || !names.has(item.key) || !['set', 'delete'].includes(item.operation)) throw storageWriteError('StorageDataError', '每个变更键必须有对应基线');
                if (item.operation === 'delete') return {key: item.key, operation: 'delete', fingerprint: storageContentKey(undefined)};
                if (!isPlainStorable(item.value)) storageContentKey(item.value);
                // plain:true = 调用方保证传进来的是本模块刚 unwrap 出来的纯对象（聊天走这条），
                //   跳过这次深拷贝。IDB 的 put() 在调用瞬间自己会做结构化克隆，JS 侧这份是白拷。
                const value = item.plain === true ? item.value : cloneForStorage(item.value);
                if (item.key === 'rp_hub_characters' && Array.isArray(value)) window.RPLocalStore?.assignFolders(value);
                if (value === undefined) throw storageWriteError('StorageDataError', '删除键须显式使用delete');
                return {key: item.key, operation: 'set', value, fingerprint: isChunkedBodyKey(item.key) ? null : sealImmutableFingerprint(value)};
            });
            if (new Set(changes.map(item => item.key)).size !== changes.length) throw storageWriteError('StorageDataError', '变更键重复');
            if (!mainDb) await initDB();
            const perform = () => runStorageWriteTransaction(mainDb, (store, transaction, abortWith) => {
                let remaining = expected.length;
                const actual = new Array(expected.length);
                expected.forEach((item, index) => {
                    const request = store.get(item.key);
                    request.onsuccess = () => {
                        try {
                            actual[index] = request.result;
                            if (--remaining !== 0) return;
                            assertStorageWriteAllowed(options, writeEpoch);
                            if (expected.some((entry, i) => storageContentKey(actual[i]) !== entry.fingerprint)) {
                                throw storageWriteError('StorageConflictError', '基线已被其他操作修改，未覆盖新数据');
                            }
                            for (const change of changes) {
                                if (change.operation === 'delete') store.delete(change.key);
                                else store.put(change.value, change.key);
                            }
                        } catch (error) { abortWith(error); }
                    };
                });
            }, options);
            try { await acceptMirrorFailure(perform()); }
            catch (error) {
                if (!isDatabaseClosingError(error)) throw error;
                await reopenAfterStorageError(error);
                assertStorageWriteAllowed(options, writeEpoch);
                // CAS repeats the persistent comparison inside the new transaction, not a blind put.
                await acceptMirrorFailure(perform());
            }
            committed = true;
            if (!changes.length) return {status: 'unchanged', committed: false, writeEpoch};
            const verifyKeys = changes.map(item => item.key);
            // 同正文的联动事务只推进版本，仍须与其它变更一起回读目录、核对所有分块键。
            const unchangedMemory = command.memoryPermit === memoryProtocolPermit && command.unchangedMemory;
            if (unchangedMemory) verifyKeys.push(unchangedMemory.key);
            const actual = await readStoredVerificationSet(verifyKeys);
            if (unchangedMemory) {
                const entry = actual.pop();
                if (storageComparisonKey(entry.key, entry.value) !== storageComparisonKey(unchangedMemory.key, unchangedMemory.value)) {
                    throw storageWriteError('StorageVerificationError', '事务已提交，但记忆正文已变化；请重新载入核对');
                }
            }
            if (actual.some((item, i) => storageComparisonKey(item.key, item.value) !==
                (changes[i].fingerprint ?? storageComparisonKey(item.key, changes[i].value)))) {
                throw storageWriteError('StorageVerificationError', '事务已提交，但回读内容已变化；请重新载入核对');
            }
            return {status: 'committed', committed: true, writeEpoch, records: actual};
        } catch (error) {
            committed ||= error?.committed === true;
            const status = committed ? 'committed_unverified'
                : error?.name === 'StoragePausedError' ? 'paused'
                : error?.name === 'StorageConflictError' ? 'conflict'
                : error?.name === 'AbortError' && command.signal?.aborted ? 'cancelled' : 'error';
            return {status, committed, writeEpoch, error};
        }
    };

    // B1: sidecar is outside classic_memories_*; deletion retains only an opaque revision tombstone.
    // Existing arrays/keys/DB version are unchanged. This metadata must not be reused by a restore.
    const MEMORY_STATE_NAME = 'b1_memory_state';
    const memoryProtocolPermit = Symbol('memory-commit');
    const memoryStates = new WeakMap();
    const memoryScopeFromKey = key => typeof key === 'string' && key.startsWith(storageKey('classic_memories') + '_')
        ? key.slice((storageKey('classic_memories') + '_').length) : null;
    const memoryStateKey = scopeId => scopedStorageKey(MEMORY_STATE_NAME, scopeId);
    const newMemoryRevision = () => {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    };
    const isProtectedMemoryKey = key => memoryScopeFromKey(key) !== null
        || String(key).startsWith(storageKey(MEMORY_STATE_NAME) + '_');
    const validateMemoryRecords = (data, metadata) => {
        if (data !== undefined && !Array.isArray(data)) throw storageWriteError('StorageDataError', '记忆数据不是数组，已阻止覆盖');
        if (metadata !== undefined && (!metadata || metadata.schema !== 1 || !/^[a-f0-9]{32}$/.test(metadata.revision)
            || typeof metadata.deleted !== 'boolean')) throw storageWriteError('StorageDataError', '记忆版本记录损坏，已阻止覆盖');
        if (metadata?.deleted && data !== undefined) throw storageWriteError('StorageDataError', '已删除记忆仍有正文，请先检查恢复数据');
        // A live revision with no body means the pair was broken outside this protocol (partial restore,
        // hand-edited record). Refusing it stops a legacy read from silently resurrecting stale content.
        if (metadata !== undefined && !metadata.deleted && data === undefined) {
            throw storageWriteError('StorageDataError', '记忆版本记录缺少正文，请先检查恢复数据');
        }
        storageContentKey(data);
    };
    const makeMemoryState = (scopeId, data, metadata, writeEpoch, rawRecord) => {
        const persistedRecord = rawRecord !== undefined ? rawRecord : (Array.isArray(data) ? memoryVersions.get(data) : undefined);
        const frozenData = data === undefined
            ? undefined
            : (immutableFingerprints.has(data) ? data : cloneForStorage(data));
        const frozenMeta = metadata === undefined
            ? undefined
            : (immutableFingerprints.has(metadata) ? metadata : cloneForStorage(metadata));
        validateMemoryRecords(frozenData, frozenMeta);
        if (frozenData !== undefined) sealImmutableFingerprint(frozenData);
        if (frozenMeta !== undefined) sealImmutableFingerprint(frozenMeta);
        const frozenRaw = persistedRecord !== undefined
            ? (immutableFingerprints.has(persistedRecord) ? persistedRecord : sealImmutableFingerprintHolder(cloneForStorage(persistedRecord)))
            : frozenData;
        const copyList = () => cloneForStorage(frozenData || []);
        let detachedList = null;
        const state = {};
        Object.defineProperties(state, {
            scopeId: { value: scopeId, enumerable: true },
            revision: { value: metadata?.revision || null, enumerable: true },
            deleted: { value: metadata?.deleted === true, enumerable: true },
            exists: { value: data !== undefined, enumerable: true },
            list: { get: () => (detachedList ||= copyList()), enumerable: true },
            // 运行时会再标准化一遍，用一次性副本，不在整场对话中多挂一份未标准化的来源树。
            copyList: { value: copyList },
            // 维护前后比较原始正文。旧存档缺少编号等字段时，界面会补齐，不能拿它与库内原文比。
            sameStoredBody: { value: other => {
                const captured = memoryStates.get(other);
                return captured?.scopeId === scopeId && !!captured.metadata?.deleted === !!frozenMeta?.deleted
                    && storageContentKey(captured.data) === storageContentKey(frozenData);
            } },
            writeEpoch: { value: writeEpoch, enumerable: true }
        });
        Object.freeze(state);
        // The public list is a detached working copy; mutating it cannot change the captured baseline.
        memoryStates.set(state, { scopeId, data: frozenData, rawData: frozenRaw, metadata: frozenMeta, writeEpoch });
        return state;
    };
    const sealImmutableFingerprintHolder = (obj) => {
        sealImmutableFingerprint(obj);
        return obj;
    };
    const readMemoryState = async (scopeId, options = {}) => {
        if (typeof scopeId !== 'string' || !scopeId) throw storageWriteError('MemoryScopeError', '记忆作用域不存在');
        const writeEpoch = storageWriteEpoch;
        const dataKey = scopedStorageKey('classic_memories', scopeId), metaKey = memoryStateKey(scopeId);
        const records = await (options.deferChunks ? readStoredVerificationSet : readStoredValueSet)([dataKey, metaKey]);
        if (writeEpoch !== storageWriteEpoch) throw storageWriteError('StorageConflictError', '读取期间存储已切换维护代次');
        if (options.deferChunks && isMemoryDirectory(records[0].value)) {
            // verifyOnly 在同一事务核对目录和每个分块键；只签发提示，不签发可写的 memoryState。
            validateMemoryRecords([], records[1].value);
            return Object.freeze({ scopeId, deferred: true, length: records[0].value.length, writeEpoch });
        }
        let state = makeMemoryState(scopeId, records[0].value, records[1].value, writeEpoch);
        if (state.exists || state.deleted || !legacyDb || options.migrate === false) return state;
        const legacy = await dbGetFrom(legacyDb, legacyScopedStorageKey('classic_memories', scopeId));
        if (legacy === undefined) return state;
        validateMemoryRecords(legacy, undefined);
        const migrated = await commitMemoryState(state, legacy, { guard: options.guard });
        if (migrated.status === 'conflict') return readMemoryState(scopeId, { ...options, migrate: false });
        if (migrated.status !== 'committed') throw Object.assign(migrated.error || new Error('旧记忆迁移未完成'), { committed: migrated.committed });
        return migrated.state;
    };
    // 未编辑的视图只读核对目录、版本和分块键，不占用写入事务，也不改存档。
    const verifyMemoryState = async (state, guard) => {
        const captured = memoryStates.get(state);
        if (!captured) throw storageWriteError('MemoryProtocolError', '缺少真实读取的记忆基线');
        const { scopeId, rawData, metadata, writeEpoch } = captured;
        if (metadata?.deleted) throw storageWriteError('MemoryDeletedError', '作用域已删除，不能由旧任务复活');
        const dataKey = scopedStorageKey('classic_memories', scopeId), metaKey = memoryStateKey(scopeId);
        const verify = async () => {
            assertStorageWriteAllowed({ guard }, writeEpoch);
            const [data, meta] = await readStoredVerificationSet([dataKey, metaKey]);
            assertStorageWriteAllowed({ guard }, writeEpoch);
            if (storageComparisonKey(dataKey, data.value) !== storageComparisonKey(dataKey, rawData)
                || storageContentKey(meta.value) !== storageContentKey(metadata)) {
                throw storageWriteError('StorageConflictError', '基线已被其他操作修改，未覆盖新数据');
            }
            return { status: 'unchanged', committed: false, writeEpoch, state };
        };
        try {
            try { return await verify(); }
            catch (error) {
                if (isDatabaseClosingError(error)) await reopenAfterStorageError(error);
                else if (error?.name !== 'AbortError') throw error;
                // 只读事务中断可重试一次，每次都以原作用域和维护代次为准。
                return await verify();
            }
        } catch (error) {
            const status = error?.name === 'StorageConflictError' ? 'conflict'
                : error?.name === 'StoragePausedError' ? 'paused' : 'error';
            return { status, committed: false, writeEpoch, error };
        }
    };
    const commitMemoryState = async (state, nextList, options = {}) => {
        const captured = memoryStates.get(state);
        if (!captured) return { status: 'error', committed: false, error: storageWriteError('MemoryProtocolError', '缺少真实读取的记忆基线') };
        const { scopeId, data, rawData, metadata, writeEpoch } = captured;
        try {
            if (metadata?.deleted && !options.delete && options.recreate !== true) throw storageWriteError('MemoryDeletedError', '作用域已删除，不能由旧任务复活');
            if (!options.delete && !Array.isArray(nextList)) {
                throw storageWriteError('StorageDataError', '记忆数据不是数组，已阻止覆盖');
            }
            const nextMeta = { schema: 1, revision: newMemoryRevision(), deleted: options.delete === true };
            const nextData = options.delete ? undefined : cloneForStorage(nextList);
            if (!options.delete) {
                validateMemoryRecords(nextData, undefined);
                sealImmutableFingerprint(nextData);
            }
            sealImmutableFingerprint(nextMeta);
            const dataKey = scopedStorageKey('classic_memories', scopeId), metaKey = memoryStateKey(scopeId);
            const extraExpected = options.expected || [], extraChanges = options.changes || [];
            // Extra keys ride in this transaction, so they must never touch any memory body or sidecar:
            // another scope would be written without its own captured revision, defeating the protocol.
            if (extraExpected.some(item => isProtectedMemoryKey(item?.key))
                || extraChanges.some(item => isProtectedMemoryKey(item?.key))
                || extraExpected.some(item => item?.key === dataKey || item?.key === metaKey)
                || extraChanges.some(item => item?.key === dataKey || item?.key === metaKey)) {
                throw storageWriteError('MemoryProtocolError', '附加事务键不得写入记忆正文或版本键');
            }
            const sameBody = !options.delete && storageContentKey(data) === storageContentKey(nextData);
            // 聊天和记忆的联动事务仍推进版本、比较两侧基线；没变的正文不重写也不触发文件镜像。
            const changes = [];
            if (!sameBody) changes.push(options.delete ? { key: dataKey, operation: 'delete' }
                : { key: dataKey, operation: 'set', value: nextData, plain: true });
            if (!sameBody || extraChanges.length) changes.push({ key: metaKey, operation: 'set', value: nextMeta, plain: true }, ...extraChanges);
            let result;
            if (nextData && !sameBody && memoryDirectoryIndexed(rawData)) activeMemoryWrites.set(nextData, captured);
            try {
                result = await compareAndWriteStoredValues({
                    expected: [{ key: dataKey, value: rawData }, { key: metaKey, value: metadata }, ...extraExpected],
                    changes,
                    unchangedMemory: sameBody && extraChanges.length ? { key: dataKey, value: rawData } : null,
                    guard: options.guard, signal: options.signal, writeEpoch, memoryPermit: memoryProtocolPermit
                });
            } finally {
                if (nextData) activeMemoryWrites.delete(nextData);
            }
            if (result.status === 'committed') {
                const committedRaw = sameBody ? rawData : options.delete ? undefined : result.records?.[0]?.value;
                result.state = makeMemoryState(scopeId, sameBody ? data : nextData, nextMeta, writeEpoch, committedRaw);
            }
            if (result.status === 'unchanged') result.state = state;
            return result;
        } catch (error) { return { status: 'error', committed: false, error }; }
    };
    const requireMemoryCommit = result => {
        if (!['committed', 'unchanged'].includes(result.status)) throw Object.assign(result.error || new Error('记忆未提交'), { status: result.status, committed: result.committed === true });
        return result;
    };
    const setMemoryWithState = async (scopeId, value, options) => {
        if (!options.memoryState || options.memoryState.scopeId !== scopeId) throw storageWriteError('MemoryProtocolError', '记忆写入必须提供意图起点的版本基线');
        return requireMemoryCommit(await commitMemoryState(options.memoryState, value, options));
    };
    const deleteMemoryScope = async (scopeId, options = {}) => {
        const state = options.memoryState || await readMemoryState(scopeId, { migrate: false });
        if (state.scopeId !== scopeId) throw storageWriteError('MemoryProtocolError', '删除基线作用域不一致');
        // Keep a tombstone even if the main key was absent: legacy reads must never resurrect it.
        return requireMemoryCommit(await commitMemoryState(state, undefined, { ...options, delete: true }));
    };

    // Restores write raw records, so the pair must be normalized before it reaches the store.
    // Old backups carry a body with no sidecar (synthesize a revision); a tombstone must never
    // arrive with a body. Anything else is corrupt and aborts the restore instead of half-writing.
    const prepareRestoredMemoryEntries = (entries) => {
        if (!Array.isArray(entries)) throw storageWriteError('StorageDataError', '恢复数据条目无效');
        const bodies = new Map(), metas = new Map();
        for (const entry of entries) {
            if (!entry || typeof entry.key !== 'string') continue;
            const bodyScope = memoryScopeFromKey(entry.key);
            if (bodyScope !== null) { bodies.set(bodyScope, entry.value); continue; }
            const metaScope = entry.key.startsWith(storageKey(MEMORY_STATE_NAME) + '_')
                ? entry.key.slice((storageKey(MEMORY_STATE_NAME) + '_').length) : null;
            if (metaScope) metas.set(metaScope, entry.value);
        }
        const fixes = new Map();
        const validMeta = meta => !!meta && meta.schema === 1 && /^[a-f0-9]{32}$/.test(meta.revision)
            && typeof meta.deleted === 'boolean';
        for (const scopeId of new Set([...bodies.keys(), ...metas.keys()])) {
            const body = bodies.get(scopeId), meta = metas.get(scopeId);
            if (meta !== undefined) {
                if (!validMeta(meta)) throw storageWriteError('StorageDataError', `备份中的记忆版本记录损坏（${scopeId}）`);
                fixes.set(memoryStateKey(scopeId), { schema: 1, revision: newMemoryRevision(), deleted: meta.deleted });
                if (meta.deleted) {
                    // 墓碑优先：已删除的作用域即便备份里残留正文，也不能写回正文
                    if (body !== undefined) fixes.set(memoryScopeKeyOf(scopeId), undefined);
                    continue;
                }
                if (body === undefined) throw storageWriteError('StorageDataError', `备份中的记忆版本记录缺少正文（${scopeId}）`);
                if (!Array.isArray(body)) throw storageWriteError('StorageDataError', `备份中的记忆数据不是数组（${scopeId}）`);
                continue;
            }
            if (body === undefined) continue;
            if (!Array.isArray(body)) throw storageWriteError('StorageDataError', `备份中的记忆数据不是数组（${scopeId}）`);
            fixes.set(memoryStateKey(scopeId), { schema: 1, revision: newMemoryRevision(), deleted: false });
        }
        if (!fixes.size) return entries.map(entry => ({ key: entry.key, value: entry.value }));
        const out = entries.map(entry => ({ key: entry.key, value: entry.value }));
        for (const [key, value] of fixes) {
            const index = out.findIndex(entry => entry.key === key);
            if (value === undefined) { if (index >= 0) out.splice(index, 1); continue; }
            if (index >= 0) out[index] = { key, value };
            else out.push({ key, value });
        }
        return out;
    };
    const memoryScopeKeyOf = scopeId => scopedStorageKey('classic_memories', scopeId);
    // Explicit whole-scope replacement for import/restore flows; the fresh read is the baseline,
    // so a concurrent writer still wins through the CAS instead of being overwritten.
    const replaceMemoryScopeList = async (scopeId, list, options = {}) => {
        const state = options.memoryState || await readMemoryState(scopeId, { migrate: false });
        return requireMemoryCommit(await commitMemoryState(state, list, { ...options, recreate: true }));
    };

    // B1: grouped commit for keys that share no revision protocol. One readwrite transaction, and only
    // complete counts as success, so a quota failure cannot leave half of the settings block rewritten.
    // Memory keys are refused here on purpose: they must carry a baseline through commitMemoryState.
    const commitStoredValueBatch = async (command = {}) => {
        const writeEpoch = command.writeEpoch ?? storageWriteEpoch;
        let committed = false;
        let expected, changes, options;
        try {
            options = { guard: command.guard, signal: command.signal, writeEpoch };
            assertStorageWriteAllowed(options, writeEpoch);
            // Optional baseline: when present, the whole group is conditional on those keys being
            // unchanged, so two read-modify-write callers cannot silently drop each other's edit.
            expected = (Array.isArray(command.expected) ? command.expected : []).map(item => {
                if (!item || typeof item.key !== 'string' || !item.key) throw storageWriteError('StorageDataError', '分组提交基线键无效');
                if (isProtectedMemoryKey(item.key)) throw storageWriteError('MemoryProtocolError', '记忆键必须经过版本协议提交');
                return { key: item.key, fingerprint: storageComparisonKey(item.key, item.value) };
            });
            if (new Set(expected.map(item => item.key)).size !== expected.length) {
                throw storageWriteError('StorageDataError', '分组提交基线键重复');
            }
            if (!Array.isArray(command.writes)) throw storageWriteError('StorageDataError', '分组提交必须提供写入列表');
            // No implicit delta filtering for CAS, import or general batch callers.
            let stamps;
            if (command.configDelta === true && !expected.length && mainDb) {
                if (!configStamps.has(mainDb)) configStamps.set(mainDb, new Map());
                stamps = configStamps.get(mainDb);
            }
            changes = command.writes.map(item => {
                if (!item || typeof item.key !== 'string' || !item.key) throw storageWriteError('StorageDataError', '分组提交键无效');
                if (isProtectedMemoryKey(item.key)) throw storageWriteError('MemoryProtocolError', '记忆键必须经过版本协议提交');
                const operation = item.operation || 'set';
                if (!['set', 'delete'].includes(operation)) throw storageWriteError('StorageDataError', '分组提交操作无效');
                if (operation === 'delete') return { key: item.key, operation, fingerprint: storageContentKey(undefined) };
                if (!isPlainStorable(item.value)) storageContentKey(item.value);
                let stamp;
                if (stamps && configKeys.has(item.key)) {
                    // Compare before cloneForStorage. Dates and other custom encodings
                    // still go through the original normalisation and validation path.
                    try { stamp = storageContentKey(Vue.toRaw(item.value)); }
                    catch (error) { if (error?.name !== 'StorageDataError') throw error; }
                    const prior = stamps.get(item.key);
                    if (stamp !== undefined && prior?.epoch === writeEpoch && prior.stamp === stamp && !mirrorNeedsRepair(item.key))
                        return { key: item.key, unchanged: true };
                }
                const value = cloneForStorage(item.value);
                if (item.key === 'rp_hub_characters' && Array.isArray(value)) window.RPLocalStore?.assignFolders(value);
                if (value === undefined) throw storageWriteError('StorageDataError', '删除键须显式使用delete');
                return { key: item.key, operation, value, stamp, fingerprint: isChunkedBodyKey(item.key) ? null : sealImmutableFingerprint(value) };
            });
            if (new Set(changes.map(item => item.key)).size !== changes.length) {
                throw storageWriteError('StorageDataError', '分组提交键重复');
            }
            if (stamps) changes = changes.filter(change => !change.unchanged);
            if (!changes.length) return { status: 'unchanged', committed: false, writeEpoch, records: [] };
            if (!mainDb) await initDB();
            const perform = () => runStorageWriteTransaction(mainDb, (store, transaction, abortWith) => {
                const applyChanges = () => {
                    for (const change of changes) {
                        if (change.operation === 'delete') store.delete(change.key);
                        else store.put(change.value, change.key);
                        // A later writer can invalidate this token while the mirror
                        // and readback are in flight; it must win even on a retry.
                        if (change.stamp !== undefined) {
                            change.pending = {};
                            stamps.set(change.key, change.pending);
                        }
                    }
                };
                if (!expected.length) { applyChanges(); return; }
                let remaining = expected.length;
                const actual = new Array(expected.length);
                expected.forEach((item, index) => {
                    const request = store.get(item.key);
                    request.onsuccess = () => {
                        try {
                            actual[index] = request.result;
                            if (--remaining !== 0) return;
                            assertStorageWriteAllowed(options, writeEpoch);
                            if (expected.some((entry, i) => storageContentKey(actual[i]) !== entry.fingerprint)) {
                                throw storageWriteError('StorageConflictError', '基线已被其他操作修改，未覆盖新数据');
                            }
                            applyChanges();
                        } catch (error) { abortWith(error); }
                    };
                });
            }, options);
            try { await acceptMirrorFailure(perform()); }
            catch (error) {
                if (!isDatabaseClosingError(error)) throw error;
                await reopenAfterStorageError(error);
                assertStorageWriteAllowed(options, writeEpoch);
                // Same rule as dbSet: no blind retry without an explicit source guard.
                if (typeof command.guard !== 'function') throw error;
                await acceptMirrorFailure(perform());
            }
            committed = true;
            const actual = await readStoredVerificationSet(changes.map(item => item.key));
            if (actual.some((item, index) => storageComparisonKey(item.key, item.value) !==
                (changes[index].fingerprint ?? storageComparisonKey(item.key, changes[index].value)))) {
                throw storageWriteError('StorageVerificationError', '事务已提交，但回读内容已变化；请重新载入核对');
            }
            if (stamps && writeEpoch === storageWriteEpoch && configStamps.get(mainDb) === stamps) {
                for (const change of changes) {
                    if (change.pending && stamps.get(change.key) === change.pending)
                        stamps.set(change.key, { epoch: writeEpoch, stamp: change.stamp });
                }
            }
            return { status: 'committed', committed: true, writeEpoch, records: actual };
        } catch (error) {
            committed ||= error?.committed === true;
            const status = committed ? 'committed_unverified'
                : error?.name === 'StoragePausedError' ? 'paused'
                : error?.name === 'StorageConflictError' ? 'conflict'
                : error?.name === 'AbortError' && command.signal?.aborted ? 'cancelled' : 'error';
            return { status, committed, writeEpoch, error };
        }
    };

    const setRawStoredValue = (key, value) => dbSet(String(key), value);

    // [rphub 2.9.060] 压缩存储：把「活数据」拷进一个全新文件，再换回来。
    //   IndexedDB 底层是 SQLite，删除/覆盖只把页标成空闲，从不还给系统，也没有 vacuum。
    //   所以每导入一次备份，文件就涨「旧数据 + 新数据」，且永不回落。
    //   唯一能真正缩小的办法就是重建文件。这里不动导入链路（导入变慢是用户明确反对的），
    //   只在用户主动点「压缩存储」时跑一次：
    //     1) 复制到临时库并校验键数 —— 失败就删临时库，主库一个字节都没动；
    //     2) 删主库、原地重建、从临时库写回；
    //     3) 删临时库。
    //   聊天分块的每个 part 都是独立键，按键复制即可，不需要理解目录结构。
    const COMPACT_DB_NAME = 'RPHubDB_compact';
    const COMPACT_COMPLETE_KEY = '__rp_compact_complete__';
    let compactingPromise = null;
    // 备用库写好完成标记以后，它就是唯一确定完整的一份：正式库没有逐键核对过之前，谁都不能删它。
    // 出错、被占用、被系统杀掉都留着它，当场可以接着写回，重开时也会自动接着写回。
    let compactPending = null;
    const COMPACT_LAST_KEY = 'rp-compact-last';
    const rememberCompaction = (record) => {
        try { localStorage.setItem(COMPACT_LAST_KEY, JSON.stringify({ ...record, at: Date.now() })); } catch (_) {}
    };
    const lastCompaction = () => {
        try {
            const record = JSON.parse(localStorage.getItem(COMPACT_LAST_KEY) || 'null');
            return record && Number.isFinite(record.at) && ['done', 'recovered'].includes(record.status) ? record : null;
        } catch (_) { return null; }
    };
    const isSpaceError = error => /QuotaExceededError|ENOSPC|SQLITE_FULL|disk.?full|no space left|quota/i
        .test((error?.name || '') + ' ' + (error?.message || error || ''));
    const pausedCompaction = (error, retryHint) => {
        const full = isSpaceError(error);
        return Object.assign(storageWriteError('CompactionPausedError', '压缩存储还没有做完，剩下的数据'
            + (full ? '因为手机空间不足写不回去。' : '没能写回（' + String(error?.message || error || '原因未知').slice(0, 80) + '）。')
            + '你的角色和聊天都完整保存在备用库里，没有丢。' + (full ? '请先清出一些空间，再' : '请') + retryHint), { cause: error });
    };
    // 只补正式库缺的键，已有的不覆盖；逐键核对过才算完成。
    const writeBackCompactCopy = async (temp, target, onProgress) => {
        const keys = (await readAllKeys(temp)).filter(key => key !== COMPACT_COMPLETE_KEY);
        const present = new Set(await readAllKeys(target));
        const missing = keys.filter(key => !present.has(key));
        await copyAllKeys(temp, target, missing, onProgress, '写回');
        const restored = missing.length ? new Set(await readAllKeys(target)) : present;
        const lost = keys.filter(key => !restored.has(key)).length;
        if (lost) throw storageWriteError('StorageDataError', '写回后核对还差 ' + lost + ' 项');
        return { total: keys.length, restored: missing.length };
    };
    // 正式库核对完整后才走到这里。先记下“可以直接丢弃”，再去掉完成标记、删库：
    // 万一这次没删掉，下次启动也不会把它当成待写回的数据，把之后删除的聊天又补回来。
    const COMPACT_DISCARD_KEY = 'rp-compact-discard';
    const markCompactDiscard = (value) => {
        try { value ? localStorage.setItem(COMPACT_DISCARD_KEY, '1') : localStorage.removeItem(COMPACT_DISCARD_KEY); } catch (_) {}
    };
    const discardCompactCopy = async (temp) => {
        markCompactDiscard(true);
        try { await writeOne(temp, COMPACT_COMPLETE_KEY, undefined); }
        catch (error) { console.warn('Compaction marker could not be cleared:', error); }
        try { temp.close(); } catch (_) {}
        if (await deleteDbByName(COMPACT_DB_NAME)) markCompactDiscard(false);
    };
    const recoverCompactionIfNeeded = async (dbList) => {
        if (Array.isArray(dbList) && !dbList.some(item => item?.name === COMPACT_DB_NAME)) return;
        try {
            if (localStorage.getItem(COMPACT_DISCARD_KEY) === '1') {
                if (await deleteDbByName(COMPACT_DB_NAME)) markCompactDiscard(false);
                return;
            }
        } catch (_) { /* 读不到记号就按待写回处理 */ }
        let temp;
        try { temp = await openAppDB(COMPACT_DB_NAME, DB_VERSION); }
        catch (error) {
            // 打不开就分不清里面是不是完整的一份，留着不动，正式库照常使用。
            console.warn('Compaction copy cannot be opened; keeping it:', error);
            window.__rpCompactNotice = { unreadable: true };
            return;
        }
        try {
            const marker = await readOne(temp, COMPACT_COMPLETE_KEY);
            // 没有完成标记，说明复制阶段就停了，正式库没有动过。
            if (marker?.completed === true) {
                const result = await writeBackCompactCopy(temp, mainDb,
                    (done, total) => reportStorageBoot('写回上次压缩没做完的数据', done, total));
                if (result.restored) {
                    rememberCompaction({ status: 'recovered', keys: result.total, restored: result.restored });
                    window.__rpCompactNotice = { restored: result.restored };
                }
            }
        } catch (error) {
            try { temp.close(); } catch (_) {}
            throw pausedCompaction(error, '点「重新加载」接着写回；也可以先点「数据保护导出」存一份。');
        }
        await discardCompactCopy(temp);
        if (compactPending) {
            const { keys, prevWritesPaused } = compactPending;
            finishCompaction(keys);
            endCompactionPause(prevWritesPaused);
        }
    };
    const deleteDbByName = (name) => new Promise(resolve => {
        let settled = false;
        const finish = ok => { if (!settled) { settled = true; resolve(ok); } };
        let request;
        try { request = indexedDB.deleteDatabase(name); } catch (_) { finish(false); return; }
        request.onsuccess = () => finish(true);
        request.onerror = () => finish(false);
        request.onblocked = () => finish(false);
        setTimeout(() => finish(false), 20000);
    });
    const readAllKeys = (db) => new Promise((resolve, reject) => {
        const request = db.transaction(['store'], 'readonly').objectStore('store').getAllKeys();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error || storageWriteError('UnknownError', '读取键清单失败'));
    });
    const readOne = (db, key) => new Promise((resolve, reject) => {
        const request = db.transaction(['store'], 'readonly').objectStore('store').get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || storageWriteError('UnknownError', '读取 ' + key + ' 失败'));
    });
    const writeOne = (db, key, value) => new Promise((resolve, reject) => {
        const tx = db.transaction(['store'], 'readwrite');
        const store = tx.objectStore('store');
        if (value === undefined) store.delete(key); else store.put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || storageWriteError('UnknownError', '写入 ' + key + ' 失败'));
        tx.onabort = () => reject(tx.error || storageWriteError('AbortError', '写入 ' + key + ' 已中止'));
    });
    const copyAllKeys = async (from, to, keys, onProgress, label) => {
        for (let index = 0; index < keys.length; index++) {
            const key = keys[index];
            // 一个键一个事务：单条最大是聊天的一个 4MB 分块，事务短、失败点明确。
            await writeOne(to, key, await readOne(from, key));
            onProgress?.(index + 1, keys.length, label);
        }
    };
    // 删除请求发出后撤不回来：正式库还被占用时它会排队，等占用方关闭照样执行。
    // 所以等不到结果只能当作“还在排队”，不能当成没删，更不能去动备用库。
    const removeMainDatabase = (onStage) => new Promise(resolve => {
        let request;
        const timer = setTimeout(() => resolve('waiting'), 120000);
        const finish = result => { clearTimeout(timer); resolve(result); };
        try { request = indexedDB.deleteDatabase(DB_NAME); } catch (_) { finish('failed'); return; }
        request.onsuccess = () => finish('deleted');
        request.onerror = () => finish('failed');
        request.onblocked = () => onStage?.('旧数据库还在使用中，正在等它关闭');
    });
    const finishCompaction = (keys) => {
        compactPending = null;
        chatDirectoryBaselines.clear();
        memoryDirectoryBaselines.clear();
        initialReads.clear();
        storageWriteEpoch++;
        rememberCompaction({ status: 'done', keys });
        return { keys };
    };
    const endCompactionPause = (prevWritesPaused) => {
        if (!prevWritesPaused) writesPaused = false;
        window.RPLocalStore?.setWebWritesPaused?.(false);
    };
    const compactDatabase = async (options = {}) => {
        if (compactingPromise) throw storageWriteError('InvalidStateError', '存储压缩正在进行中');
        const onProgress = options.onProgress;
        const onStage = options.onStage;
        const retryHint = '点「接着写回」再试一次；重新打开软件也会自动接着写回。';
        if (!compactPending) {
            if (!mainDb) await initDB();
            if (!mainDb) throw storageWriteError('UnknownError', '主库未打开');
        }
        const prevWritesPaused = compactPending ? compactPending.prevWritesPaused : writesPaused;
        const runCompact = async () => {
            let temp = null, refused = false;
            try {
                if (!compactPending) {
                    // Pause all external writes and wait for queued character/file writes to drain.
                    if (!prevWritesPaused) {
                        initialReads.clear();
                        storageWriteEpoch++;
                        writesPaused = true;
                        const reason = storageWriteError('StoragePausedError', '存储整理期间已暂停其他写入');
                        for (const abort of storageActiveWrites.values()) abort(reason);
                    }
                    window.RPLocalStore?.setWebWritesPaused?.(true);
                    await characterWriteQueue.catch(() => {});
                    await window.RPLocalStore?.flush?.().catch(() => {});
                    const keys = (await readAllKeys(mainDb)).filter(key => key !== COMPACT_COMPLETE_KEY);
                    if (!keys.length) throw storageWriteError('StorageDataError', '主库是空的，没有可压缩的数据');
                    onStage?.('正在创建备用库');
                    if (!await deleteDbByName(COMPACT_DB_NAME)) {
                        throw storageWriteError('InvalidStateError', '上次留下的备用库还在使用中，请重新打开软件后再压缩');
                    }
                    markCompactDiscard(false);
                    temp = await openAppDB(COMPACT_DB_NAME, DB_VERSION);
                    try {
                        onStage?.('正在复制 ' + keys.length + ' 项到备用库');
                        await copyAllKeys(mainDb, temp, keys, onProgress, '复制');
                        const copied = await readAllKeys(temp);
                        if (copied.length !== keys.length) {
                            throw storageWriteError('StorageDataError', '备用库校验失败：' + copied.length + ' / ' + keys.length);
                        }
                        // Mark temp complete only after every live key is verified so a mid-rebuild crash can recover.
                        await writeOne(temp, COMPACT_COMPLETE_KEY, { completed: true, count: keys.length, at: Date.now() });
                        // 此时正式库还没动。调用方可以在这里核对剩余空间，不够就抛错停下。
                        await options.beforeRebuild?.();
                    } catch (error) {
                        // 正式库还没有动过，备用库可以放心删掉。
                        try { temp.close(); } catch (_) {}
                        await deleteDbByName(COMPACT_DB_NAME);
                        throw error;
                    }
                    // 从这里起备用库是唯一确定完整的一份，任何失败都要保留它。
                    compactPending = { keys: keys.length, prevWritesPaused };
                    onStage?.('正在重建主库文件');
                    try { mainDb.close(); } catch (_) {}
                    mainDb = null;
                    const removed = await removeMainDatabase(onStage);
                    if (removed === 'waiting') throw storageWriteError('InvalidStateError', '旧数据库一直没有关闭');
                    refused = removed === 'failed';
                } else temp = await openAppDB(COMPACT_DB_NAME, DB_VERSION);
                if (!mainDb) mainDb = await openAppDB(DB_NAME, DB_VERSION);
                onStage?.('正在写回主库');
                const { total, restored } = await writeBackCompactCopy(temp, mainDb, onProgress);
                await discardCompactCopy(temp);
                if (refused && !restored) {
                    compactPending = null;
                    throw storageWriteError('InvalidStateError', '系统没有允许重建数据库文件，这次没有压缩，数据没有变化');
                }
                const result = finishCompaction(total);
                onStage?.('完成');
                return result;
            } catch (error) {
                try { temp?.close(); } catch (_) {}
                throw compactPending ? pausedCompaction(error, retryHint) : error;
            } finally {
                // 没写完时继续暂停其他写入：正式库还缺数据，新内容写进去会和待写回的记录打架。
                if (!compactPending) endCompactionPause(prevWritesPaused);
            }
        };
        compactingPromise = runCompact();
        try { return await compactingPromise; }
        finally { compactingPromise = null; }
    };

    // Bundle branch bodies, directory and imported memory revisions in a single CAS.
    const importBranchBatch = async (writes, memories, guard) => {
        const changes=writes.map(({key,value})=>{
            if(!isChatKey(key)&&!key.startsWith('rp_hub_branches_'))throw Error('分支键无效');
            return {key,value,operation:'set'};
        });
        for(const {scope,list} of memories){
            validateMemoryRecords(list,undefined);
            changes.push({key:memoryScopeKeyOf(scope),operation:'set',value:list},
                {key:memoryStateKey(scope),operation:'set',value:{schema:1,revision:newMemoryRevision(),deleted:false}});
        }
        const writeEpoch=storageWriteEpoch;
        const expected=await readStoredVerificationSet(changes.map(c=>c.key));
        return compareAndWriteStoredValues({expected,changes,writeEpoch,guard,memoryPermit:memoryProtocolPermit});
    };
    window.RPHubStorage = Object.freeze({
        acceptMirrorFailure,
        importBranchBatch,
        readMemoryState,
        verifyMemoryState,
        commitMemoryState,
        deleteMemoryScope,
        prepareRestoredMemoryEntries,
        replaceMemoryScopeList,
        commitStoredValueBatch,
        storageKeyFor: storageKey,
        scopedStorageKeyFor: scopedStorageKey,
        storageContentKey,
        readStoredValueSet,
        readChatBaseline,
        patchStoredChatRow,
        readChatPage,
        snapshotChatHistory,
        bindChatDisplay,
        refreshQueuedChatPanels,
        chatViewUnchanged,
        verifyChatView,
        resolveChatPanels,
        isPendingChatPanel: blocks => pendingChatPanels.has(Vue.toRaw(blocks)),
        compactDatabase,
        compactionPending: () => !!compactPending,
        lastCompaction,
        compareAndWriteStoredValues,
        putStoredRecord,
        deleteStoredRecord,
        cloneForStorage,
        // [rphub 2.9.125] 诊断用：列出库里所有键，便于确认记忆到底存在哪个作用域下
        listStorageKeys: async () => {
            if (!mainDb) await initDB();
            return readStorageKeys(mainDb);
        },
        readCharacterDirectory,
        refreshCharacterPreview,
        readCharacter,
        toCharacterStub,
        characterPreviewUrl: card => characterPreviews.get(Vue.toRaw(card))?.preview ?? card?.avatar ?? '',
        saveCharacterLibrary,
        touchCharacterLastPlayed,
        eachStoredEntry,
        iterateStoredEntries,
        deleteScopedStoredValue: (name, id, options = {}) => dbDeleteWithLegacy(scopedStorageKey(name, id), legacyScopedStorageKey(name, id), options),
        deleteStoredValue: (name, options = {}) => dbDeleteWithLegacy(storageKey(name), legacyStorageKey(name), options),
        getLegacyDb: () => legacyDb,
        getMainDb: () => mainDb,
        getScopedStoredValue: (name, id, options = {}) => dbGetWithLegacy(scopedStorageKey(name, id), legacyScopedStorageKey(name, id), options),
        getStoredValue: async (name, options = {}) => {
            const value = await dbGetWithLegacy(storageKey(name), legacyStorageKey(name), options);
            return (await expandStorageEntry({ key: storageKey(name), value })).value;
        },
        getStorageLogicalKey,
        protectionLayout: Object.freeze({
            main: DB_NAME, compactCopy: COMPACT_DB_NAME, legacy: LEGACY_DB_NAME, storageKey, legacyStorageKey,
            cardBodyKey: card => cardRecordKey(CARD_RECORD_PREFIX, card),
            cardImageKey: card => cardRecordKey(CARD_IMAGE_PREFIX, card),
            chunkLayout(value) {
                if (isChatDirectory(value)) return { valid: chatDirectoryValid(value), key: chatPartKey };
                if (isMemoryDirectory(value)) return { valid: memoryDirectoryValid(value), key: memoryPartKey };
                return null;
            },
        }),
        initDB,
        syncLocalFiles,
        isDatabaseClosingError,
        readStorageKeys,
        rollingInventory,
        readRollingRecord,
        readRollingMoments,
        rollingWriteBusy: () => writesPaused || storageActiveWrites.size > 0,
        invalidateRollingBackup: store => {
            if (window.RPRollingBackup?.tracksChanges()) store.put(generateUUID(), ROLLING_EPOCH);
        },
        setScopedStoredValue: (name, id, value, options = {}) => dbSet(scopedStorageKey(name, id), value, options),
        setWritesPaused: (paused) => {
            const next = !!paused;
            if (writesPaused !== next) {
                initialReads.clear();
                storageWriteEpoch++;
                writesPaused = next;
                const reason = storageWriteError(next ? 'StoragePausedError' : 'StorageConflictError', '存储维护状态变化，未提交事务已中止');
                for (const abort of storageActiveWrites.values()) abort(reason);
            }
        },
        getStorageWriteState: () => ({ paused: writesPaused, epoch: storageWriteEpoch }),
        setStoredValue: (name, value, options = {}) => dbSet(storageKey(name), value, options),
        unwrapForStorage
    });
})();

// --- Shared summary memory utilities ---
(function () {
    const isEmbeddingLike = value => Array.isArray(value) || ArrayBuffer.isView(value);
    const markRuntimeRaw = (value) => {
        if (!value || typeof value !== 'object') return value;
        return Vue.markRaw(value);
    };


    const bytesToBase64 = (source) => {
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < source.length; i += chunkSize) {
            binary += String.fromCharCode(...source.subarray(i, i + chunkSize));
        }
        return btoa(binary);
    };

    const base64ToInt8Array = (base64) => {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new Int8Array(bytes.buffer);
    };

    const quantizeEmbeddingForStorage = (embedding) => {
        if (!isEmbeddingLike(embedding) || embedding.length === 0) return null;
        let maxAbs = 0;
        for (let i = 0; i < embedding.length; i++) {
            const value = Math.abs(Number(embedding[i]) || 0);
            if (value > maxAbs) maxAbs = value;
        }
        if (maxAbs <= 0) return null;

        const quantized = new Int8Array(embedding.length);
        for (let i = 0; i < embedding.length; i++) {
            const scaled = Math.round(((Number(embedding[i]) || 0) / maxAbs) * 127);
            quantized[i] = Math.max(-127, Math.min(127, scaled));
        }

        return {
            embeddingQ: bytesToBase64(new Uint8Array(quantized.buffer)),
            embeddingScale: maxAbs / 127,
            embeddingDims: embedding.length,
            embeddingEncoding: 'int8:maxabs:v1'
        };
    };


    const normalizeClassicMemoryForRuntime = (memory, depth = 0, ancestors = new Set()) => {
        if (depth > 128 || !memory || typeof memory !== 'object' || ancestors.has(memory)
            || memory.classicMemory !== true || !String(memory.summary || '').trim()) {
            throw Object.assign(new Error('记忆来源树损坏或过深，未加载缩水副本'), { name: 'MemoryTreeError' });
        }
        ancestors.add(memory);
        const { storyTime: _storedStoryTime, ...memoryData } = memory;
        const fallbackTurn = Math.max(1, Number(memory.turn) || 1);
        const secondaryCompressed = memory.secondaryCompressed === true;
        const turnStart = secondaryCompressed
            ? Math.max(1, Number(memory.turnStart) || fallbackTurn)
            : fallbackTurn;
        const turnEnd = secondaryCompressed
            ? Math.max(turnStart, Number(memory.turnEnd) || fallbackTurn)
            : fallbackTurn;
        // [rphub 2.9.140] 没有 id 的记忆在这里补一个稳定 id。
        //   转移/导入过来的旧数据常常缺 id（normalize 之前只保证 classicMemory 与 summary）。
        //   缺 id 的后果是连锁的：二次压缩按 id 核对「这组原总结还在不在库里」，
        //   一条都对不上就把整批组静默跳过，进度永远停在 0/N。
        //   这里用轮次 + 摘要哈希生成，同一条记忆每次加载得到同一个 id，重启也不会漂。
        const stableId = (() => {
            const existing = String(memory.id || '').trim();
            if (existing) return existing;
            const text = String(memory.summary || '');
            let hash = 2166136261;
            for (let index = 0; index < text.length; index += 1) {
                hash ^= text.charCodeAt(index);
                hash = Math.imul(hash, 16777619) >>> 0;
            }
            const no = Number.isInteger(memory.no) ? memory.no : '';
            return 'cm-' + turnStart + '-' + turnEnd + '-' + no + '-' + hash.toString(16);
        })();
        const normalized = {
            ...memoryData,
            id: stableId,
            turn: secondaryCompressed ? turnEnd : fallbackTurn,
            summary: String(memory.summary || '').trim(),
            sourceUserIds: Array.isArray(memory.sourceUserIds) ? memory.sourceUserIds.filter(Boolean) : [],
            sourceAssistantIds: Array.isArray(memory.sourceAssistantIds) ? memory.sourceAssistantIds.filter(Boolean) : []
        };
        if (secondaryCompressed) {
            normalized.secondaryCompressed = true;
            normalized.turnStart = turnStart;
            normalized.turnEnd = turnEnd;
        }
        if (memory.sourceMemories !== undefined && !Array.isArray(memory.sourceMemories)) {
            throw Object.assign(new Error('记忆来源必须是数组，未加载缩水副本'), { name: 'MemoryTreeError' });
        }
        if (Array.isArray(memory.sourceMemories)) {
            normalized.sourceMemories = memory.sourceMemories.map(item => normalizeClassicMemoryForRuntime(item, depth + 1, ancestors));
        } else if (secondaryCompressed) normalized.sourceMemories = [];
        ancestors.delete(memory);
        return markRuntimeRaw(normalized);
    };

    const prepareClassicMemoriesForRuntime = (items) => {
        if (items === undefined) return [];
        if (!Array.isArray(items)) throw Object.assign(new Error('记忆列表损坏，未用空表替代'), { name: 'MemoryTreeError' });
        return items.map(memory => normalizeClassicMemoryForRuntime(memory));
    };

    // 每条总结记忆有一个持久编号（显示为 M编号），上下文、召回和正文引用共用；旧数据按轮次顺序补号。
    const flattenClassicMemories = items => {
        const out = [], ancestors = new Set(), emitted = new Set();
        const visit = (list, depth) => {
            if (!Array.isArray(list) || depth > 128) throw Object.assign(new Error('记忆来源树损坏或过深'), { name: 'MemoryTreeError' });
            for (const memory of list) {
                if (!memory || typeof memory !== 'object' || ancestors.has(memory)) throw Object.assign(new Error('记忆来源树存在循环或无效节点'), { name: 'MemoryTreeError' });
                ancestors.add(memory);
                if (memory.sourceMemories !== undefined) visit(memory.sourceMemories, depth + 1);
                ancestors.delete(memory);
                if (!emitted.has(memory)) { emitted.add(memory); out.push(memory); }
            }
        };
        visit(items === undefined ? [] : items, 0);
        return out;
    };
    const getNextClassicMemoryNo = items => flattenClassicMemories(items)
        .reduce((max, memory) => Math.max(max, Number.isInteger(memory?.no) ? memory.no : 0), 0) + 1;
    const numberClassicMemories = items => {
        let next = getNextClassicMemoryNo(items);
        flattenClassicMemories(items)
            .filter(memory => memory && !Number.isInteger(memory.no))
            .sort((a, b) => (a.secondaryCompressed === true) - (b.secondaryCompressed === true)
                || (Number(a.turnStart || a.turn) || 0) - (Number(b.turnStart || b.turn) || 0)
                || (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0))
            .forEach(memory => { memory.no = next++; });
        return items;
    };


    const trimMemoryText = (text, maxLength) => {
        const cleanText = String(text || '').replace(/\n{3,}/g, '\n\n').trim();
        return cleanText.length <= maxLength ? cleanText : `${cleanText.slice(0, maxLength)}...`;
    };

    const getClassicMemoryKey = (sourceAssistantIds, turn = 0) => {
        const ids = Array.isArray(sourceAssistantIds) ? sourceAssistantIds.filter(Boolean) : [];
        return ids.length > 0 ? ids.join('|') : `turn:${Number(turn) || 0}`;
    };


    const normalizeEmbedding = embedding => {
        const values = isEmbeddingLike(embedding) ? Array.from(embedding) : [];
        return values.length && values.every(value => typeof value === 'number' && Number.isFinite(value))
            ? values : [];
    };

    const cosineSimilarity = (a, b) => {
        if (!isEmbeddingLike(a) || !isEmbeddingLike(b) || !a.length || a.length !== b.length) return -1;
        let dot = 0, normA = 0, normB = 0;
        for (let i = 0; i < a.length; i++) {
            dot += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }
        return normA && normB ? dot / Math.sqrt(normA * normB) : -1;
    };

    // 二次压缩仍保留逐轮总结；增强模式只索引这些基础总结。
    // 2.8.30（RP-Hub）：官方原实现只做递归 flatMap、**不去重**。分段主线（「按轮数补录主线」）
    // 的 sourceMemories 是顶层逐轮总结的深拷贝，而分段条目自己又保留在 classicMemories 里
    // ⇒ 同一轮出现两份相同内容，会重复占用召回名额（SUMMARY_RECALL_LIMIT），也重复喂给总纲。
    // 这里在**原函数内部**去重（所有既有调用点自动受益，不必逐个去改官方代码）。
    // 保留**先出现**的那份：顶层原条目在数组中先于分段主线，也就是用户可能刚编辑过的最新文本。
    const getSummarySources = items => {
        const roots = Array.isArray(items) ? items : [];
        const keyOf = memory => memory.id ? 'id:' + String(memory.id)
            : 't:' + Number(memory.turn || memory.turnEnd || 0) + '#' + String(memory.summary || '').slice(0, 64);
        const top = new Map();
        roots.forEach(memory => {
            if (memory && !memory.secondaryCompressed && memory.classicMemory) top.set(keyOf(memory), memory);
        });
        const seen = new Set(), out = [];
        const walk = list => (Array.isArray(list) ? list : []).forEach(memory => {
            if (!memory || memory.enabled === false) return;
            if (memory.secondaryCompressed) { walk(memory.sourceMemories); return; }
            if (!memory.classicMemory || !memory.summary) return;
            const key = keyOf(memory);
            const preferred = top.get(key) || memory;
            if (seen.has(key) || preferred.enabled === false || !preferred.summary) return;
            seen.add(key);
            out.push(preferred);
        });
        walk(roots);
        return out;
    };

    const embeddingCache = new WeakMap();
    const getSummaryEmbedding = memory => {
        if (!memory?.embeddingQ) return [];
        const cached = embeddingCache.get(memory);
        if (cached?.encoded === memory.embeddingQ) return cached.value;
        try {
            const value = base64ToInt8Array(memory.embeddingQ);
            if (value.length !== memory.embeddingDims) return [];
            embeddingCache.set(memory, { encoded: memory.embeddingQ, value });
            return value;
        } catch (_) {
            return [];
        }
    };

    const buildSummaryEmbeddingText = memory =>
        `用户原输入：\n${memory.sourceUserText || ''}\n\n本轮总结：\n${memory.summary || ''}`;

    // 向量坐标必须能自证「算的是哪段文本」。旧条目没有这个字段时不能靠它反推历史输入，
    // 因此它只用于两种情况：写入时记录、以及「有指纹但不符」时判定坐标为脏。
    // 双通道 FNV + 长度参与，避免单路 32 位碰撞把两段不同文本判成同一坐标。
    const summaryEmbeddingFingerprint = memory => {
        const text = buildSummaryEmbeddingText(memory || {});
        let h1 = 0x811c9dc5, h2 = 0x01000193;
        for (let i = 0; i < text.length; i++) {
            const code = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
            h2 = Math.imul(h2 ^ code, 0x85ebca6b) >>> 0;
            h2 = (h2 ^ (h2 >>> 13)) >>> 0;
        }
        return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}:${text.length.toString(36)}`;
    };

    window.RPHubMemoryUtils = Object.freeze({
        buildSummaryEmbeddingText,
        cosineSimilarity,
        flattenClassicMemories,
        getClassicMemoryKey,
        getNextClassicMemoryNo,
        getSummaryEmbedding,
        getSummarySources,
        markRuntimeRaw,
        normalizeEmbedding,
        numberClassicMemories,
        prepareClassicMemoriesForRuntime,
        quantizeEmbeddingForStorage,
        summaryEmbeddingFingerprint,
        trimMemoryText
    });
})();

// --- Context utilities ---
(function () {
    const { prompts: BUILTIN_PROMPTS } = window.RPHubBuiltinContent;
    const escapeXmlAttribute = (value) => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const escapeXmlText = (value) => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const indentXmlText = (text, spaces) => {
        const prefix = ' '.repeat(spaces);
        return String(text || '')
            .split(/\r?\n/)
            .map(line => `${prefix}${line}`)
            .join('\n');
    };

    const isRoleMemoryContextContent = content => String(content || '').trimStart().startsWith('[角色记忆');

    const appendEnhancedMemoryRecall = (messages, memories) => {
        if (!memories.length) return messages;
        let index = messages.length - 1;
        while (index >= 0 && (messages[index].role !== 'user' || messages[index].tool_calls)) index--;
        if (index < 0) return messages;
        const block = [
            '<enhanced_memory_recall>',
            ...BUILTIN_PROMPTS.enhancedMemoryRecallDescription,
            ...memories.map(memory => [
                `  <memory_fragment id="M${escapeXmlAttribute(memory.no)}" turn="${escapeXmlAttribute(memory.turn)}" similarity="${(memory.score * 100).toFixed(1)}%">`,
                `    <user_input>${escapeXmlText(memory.sourceUserText)}</user_input>`,
                `    <summary>${escapeXmlText(memory.summary)}</summary>`,
                '  </memory_fragment>'
            ].join('\n')),
            '</enhanced_memory_recall>'
        ].join('\n');
        return messages.map((message, messageIndex) => messageIndex === index
            ? { ...message, content: `${message.content}\n\n${block}`, _enhancedMemoryRecallCount: memories.length }
            : message);
    };

    const getMessageSourceIndexes = (message, index) => {
        const source = message._sourceIndexes;
        if (!Array.isArray(source)) return [index];
        return [...source];
    };

    const toPlainContextMessage = (message, index, trackSources) => {
        const nextMessage = {
            role: message.role,
            name: message.name,
            content: String(message.content || '')
        };
        if (message.id) nextMessage.id = message.id;
        if (Number.isFinite(message._contextFloor)) nextMessage._contextFloor = message._contextFloor;
        if (message._preventContextMerge === true) nextMessage._preventContextMerge = true;
        if (message._classicMemory === true) nextMessage._classicMemory = true;
        if (message._from) nextMessage._from = message._from;
        if (trackSources) nextMessage._sourceIndexes = getMessageSourceIndexes(message, index);
        else if (Array.isArray(message._sourceIndexes)) nextMessage._sourceIndexes = getMessageSourceIndexes(message, index);
        if (Array.isArray(message._worldInfoEntries)) nextMessage._worldInfoEntries = message._worldInfoEntries;
        return nextMessage;
    };

    const mergeConsecutiveRoleMessages = (messages, options = {}) => {
        const {
            mergeRoles = ['user', 'assistant'],
            includeSystem = true,
            trackSources = false,
            separateRows = false
        } = options;
        const mergeRoleSet = new Set(mergeRoles);
        const merged = [];
        (Array.isArray(messages) ? messages : []).forEach((message, index) => {
            if (!message || typeof message !== 'object') return;
            if (!includeSystem && message.role === 'system') return;

            const nextMessage = toPlainContextMessage(message, index, trackSources);
            // 酒馆深度按单条消息计。只给上下文副本加标记，避免先复制整份响应式楼层。
            if (separateRows) nextMessage._preventContextMerge = true;
            const previous = merged[merged.length - 1];
            if (previous
                && previous.role === nextMessage.role
                && mergeRoleSet.has(nextMessage.role)
                && previous._preventContextMerge !== true
                && nextMessage._preventContextMerge !== true) {
                previous.content = [previous.content, nextMessage.content].filter(Boolean).join('\n\n');
                if (!previous.name && nextMessage.name) previous.name = nextMessage.name;
                if (Number.isFinite(nextMessage._contextFloor)) {
                    previous._contextFloor = Number.isFinite(previous._contextFloor)
                        ? Math.min(previous._contextFloor, nextMessage._contextFloor)
                        : nextMessage._contextFloor;
                }
                if (trackSources || previous._sourceIndexes || nextMessage._sourceIndexes) {
                    // toPlainContextMessage 已经复制过索引。连续同角色时只追加新来源，
                    // 不必在每次合并时重建从第一楼开始的整个数组。
                    const indexes = previous._sourceIndexes ||= [];
                    for (const source of nextMessage._sourceIndexes || []) indexes.push(source);
                }
                if (previous._worldInfoEntries || nextMessage._worldInfoEntries) {
                    previous._worldInfoEntries = [
                        ...(previous._worldInfoEntries || []),
                        ...(nextMessage._worldInfoEntries || [])
                    ];
                }
                return;
            }
            merged.push(nextMessage);
        });
        return merged;
    };

    const postprocessContextMessages = (messages) => mergeConsecutiveRoleMessages(messages);

    const getPostprocessedChatMessages = (messages, options = {}) => {
        const { includeSystem = false } = options;
        return mergeConsecutiveRoleMessages(messages, {
            includeSystem,
            trackSources: true,
            separateRows: options.separateRows
        });
    };

    const buildConversationTurnSnapshot = (messages, options = {}) => {
        const { includeSystem = false, alreadyPostprocessed = false } = options;
        const processedMessages = alreadyPostprocessed
            ? (Array.isArray(messages) ? messages : [])
                .filter(message => message && typeof message === 'object' && (includeSystem || message.role !== 'system'))
                .map((message, index) => {
                    const nextMessage = toPlainContextMessage(message, index, false);
                    nextMessage._sourceIndexes = getMessageSourceIndexes(message, index);
                    return nextMessage;
                })
            : getPostprocessedChatMessages(messages, { includeSystem });

        const turns = [];
        let pendingUser = null;
        processedMessages.forEach((message, messageIndex) => {
            if (message.role === 'system') return;
            const sourceIndexes = message._sourceIndexes;
            const sourceStartIndex = sourceIndexes.length ? Math.min(...sourceIndexes) : messageIndex;
            const sourceEndIndex = sourceIndexes.length ? Math.max(...sourceIndexes) : messageIndex;

            if (message.role === 'user') {
                pendingUser = { message, messageIndex, sourceIndexes, sourceStartIndex, sourceEndIndex };
                return;
            }
            if (message.role !== 'assistant' || !pendingUser) return;

            const turn = turns.length + 1;
            turns.push({
                turn,
                user: pendingUser.message,
                assistant: message,
                messages: [pendingUser.message, message],
                messageIndexes: [pendingUser.messageIndex, messageIndex],
                sourceIndexes: [...pendingUser.sourceIndexes, ...sourceIndexes],
                startIndex: pendingUser.sourceStartIndex,
                endIndex: sourceEndIndex
            });
            pendingUser = null;
        });
        return { messages: processedMessages, turns };
    };

    const getConversationTurnAtIndexFromSnapshot = (snapshot, index) => {
        if (!Number.isFinite(index) || index < 0) return null;
        const matchedTurn = snapshot.turns.find(turn => turn.sourceIndexes.includes(index));
        if (matchedTurn) return matchedTurn.turn;
        return snapshot.turns.filter(turn => turn.endIndex < index).length + 1;
    };

    const toNonNegativeNumber = (value, fallback = 0) => {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(0, number) : fallback;
    };

    const createWorldInfoRegex = (pattern) => {
        let source = String(pattern || '');
        let flags = 'i';
        if (source.startsWith('/') && source.lastIndexOf('/') > 0) {
            const lastSlash = source.lastIndexOf('/');
            const potentialFlags = source.slice(lastSlash + 1);
            if (/^[dgimsuvy]*$/.test(potentialFlags)) {
                source = source.slice(1, lastSlash);
                flags = potentialFlags;
            }
        }
        flags = flags.replace(/g/g, '');
        if (!flags.includes('i')) flags += 'i';
        if (/\\[pP]\{/.test(source) && !flags.includes('u')) flags += 'u';
        return new RegExp(source, flags);
    };

    // 同一段扫描文本要和几千条世界书的关键词逐个比对，小写结果只算一次。
    let lowerCaseCache = { text: '', lower: '' };
    const worldInfoKeyMatchesText = (entry, key, text) => {
        const rawKey = String(key || '').trim();
        const rawText = String(text || '');
        if (!rawKey || !rawText) return false;
        if (!entry?.useRegex) {
            if (lowerCaseCache.text !== rawText) lowerCaseCache = { text: rawText, lower: rawText.toLowerCase() };
            return lowerCaseCache.lower.includes(rawKey.toLowerCase());
        }
        try {
            return createWorldInfoRegex(rawKey).test(rawText);
        } catch (_) {
            console.warn(`Invalid world info regex: ${rawKey}`);
            return false;
        }
    };

    // 酒馆条目只发正文，不加标题；标题在酒馆里是给作者自己看的。
    const worldInfoText = entry => entry.tavern ? String(entry.content || '') : `[${entry.comment || 'Entry'}]\n${entry.content}`;

    // tavernScan：{ context, messages, scripts, timed }。带 tavern 的条目按酒馆的规矩触发，其余条目照旧。
    const resolveWorldInfoEntries = (entries, messages, settings, tavernScan = null) => {
        const enabledEntries = (Array.isArray(entries) ? entries : []).filter(entry => entry?.enabled !== false);
        const activeEntries = tavernScan ? enabledEntries.filter(entry => !entry.tavern) : enabledEntries;
        const chatMessages = Array.isArray(messages) ? messages : [];
        const probabilityResults = new Map();
        const triggerMap = new Map();
        const scanTexts = new Map();

        const passesProbability = (entry) => {
            const probability = Math.min(100, toNonNegativeNumber(entry?.probability, 100));
            if (entry?.useProbability === false || probability >= 100) return true;
            if (!probabilityResults.has(entry)) {
                probabilityResults.set(entry, probability > 0 && Math.random() * 100 < probability);
            }
            return probabilityResults.get(entry) === true;
        };

        activeEntries.forEach(entry => {
            if (entry.constant) {
                triggerMap.set(entry, { score: Infinity, matchedKeys: ['常驻 (Constant)'] });
                return;
            }

            const rawScanDepth = toNonNegativeNumber(entry.scanDepth ?? settings.scanDepth, 0);
            const maxScanDepth = toNonNegativeNumber(settings.maxDepth, 0);
            const scanDepth = maxScanDepth > 0 ? Math.min(rawScanDepth, maxScanDepth) : rawScanDepth;
            const keys = Array.isArray(entry.keys) ? entry.keys : [];
            if (scanDepth === 0 || keys.length === 0 || !passesProbability(entry)) return;

            if (!scanTexts.has(scanDepth)) scanTexts.set(scanDepth, chatMessages.slice(-scanDepth).map(message => message?.content || '').join('\n'));
            const scanText = scanTexts.get(scanDepth);
            const matchedKeys = keys
                .map(key => String(key || '').trim())
                .filter(key => key && worldInfoKeyMatchesText(entry, key, scanText));
            if (matchedKeys.length > 0) {
                triggerMap.set(entry, { score: matchedKeys.length, matchedKeys: [...new Set(matchedKeys)] });
            }
        });

        const resolvedEntries = [...triggerMap.keys()].sort((a, b) => {
            if (a.constant && !b.constant) return -1;
            if (!a.constant && b.constant) return 1;
            return (b.order || 0) - (a.order || 0);
        });
        const groups = {
            system_top: [],
            global_note: [],
            before_char: [],
            after_char: [],
            user_top: [],
            assistant_top: [],
            at_depth: []
        };
        resolvedEntries.forEach(entry => {
            const position = Object.prototype.hasOwnProperty.call(groups, entry.position) ? entry.position : 'at_depth';
            groups[position].push(entry);
        });
        let timed = null;
        const tavernEntries = [], outlets = {};
        if (tavernScan) {
            const tavern = window.RPTavern, { context, scripts = [] } = tavernScan;
            const result = tavern.activate(enabledEntries.filter(entry => entry.tavern), tavernScan.messages,
                { scanDepth: settings.scanDepth, maxDepth: settings.maxDepth, ...tavernScan.settings, timed: tavernScan.timed }, context);
            timed = result.timed;
            for (const { entry, content, reason } of result.entries) {
                const place = tavern.entryPosition(entry);
                const shown = { ...entry, content: scripts.reduce((text, script) => tavern.runRegex(script, text,
                    { isPrompt: true, role: 'world', depth: place === 4 ? Number(entry.depth) || 0 : null, context }), content) };
                if (!shown.content) continue;
                triggerMap.set(shown, { score: entry.constant ? Infinity : reason.length, matchedKeys: reason });
                if (place === 7) { const name = entry.tavern.outletName; if (name) outlets[name] = [outlets[name], shown.content].filter(Boolean).join('\n'); continue; }
                tavernEntries.push(shown);
                // 同一处次序相同时，保持上面算好的先后。
                groups[Object.prototype.hasOwnProperty.call(groups, shown.position) ? shown.position : 'at_depth'].push(shown);
            }
            context.outlets = outlets;
        }
        Object.values(groups).forEach(group => group.sort((a, b) => (a.order || 0) - (b.order || 0)));

        return { entries: [...resolvedEntries, ...tavernEntries], groups, triggerMap, timed, tavernEntries };
    };

    const buildContextViewerState = ({
        messages,
        budgetedEntries,
        triggeredEntries: triggerMap,
        postprocessedChatHistory: chatMessages,
        worldInfoSettings
    }) => {
        const escapeHtml = (value) => String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
        const getDisplayName = (entry) => entry.comment || entry.name || '未命名条目';
        const floorInfo = new Map();
        const scanDepth = toNonNegativeNumber(worldInfoSettings.scanDepth, 2);
        const maxScanDepth = toNonNegativeNumber(worldInfoSettings.maxDepth, 0);

        triggerMap.forEach((data, entry) => {
            const rawEntryScanDepth = toNonNegativeNumber(entry.scanDepth ?? scanDepth, 0);
            const entryScanDepth = maxScanDepth > 0 ? Math.min(rawEntryScanDepth, maxScanDepth) : rawEntryScanDepth;
            const entryStart = Math.max(0, chatMessages.length - entryScanDepth);

            data.matchedKeys.forEach(key => {
                if (key === '常驻 (Constant)') return;
                for (let index = entryStart; index < chatMessages.length; index++) {
                    if (!worldInfoKeyMatchesText(entry, key, chatMessages[index].content)) continue;
                    if (!floorInfo.has(key)) floorInfo.set(key, new Set());
                    floorInfo.get(key).add(index + 1);
                }
            });
        });

        const getTriggerText = (entry) => {
            const entryData = triggerMap.get(entry);
            if (!entryData?.matchedKeys) return '关联触发';
            return entryData.matchedKeys.map(key => {
                if (key === '常驻 (Constant)') return '常驻';
                const floors = floorInfo.get(key);
                return floors?.size > 0
                    ? `${key} (${Array.from(floors).map(floor => `F${floor}`).join(', ')})`
                    : key;
            }).join(', ');
        };

        const worldInfoContents = budgetedEntries
            .map(entry => String(entry.content || '').trim())
            .filter(Boolean);
        const triggeredWorldInfos = budgetedEntries.map(entry => ({
            name: getDisplayName(entry),
            triggers: getTriggerText(entry)
        }));
        const contextMessages = messages.map(message => {
            const injectedWorldInfos = new Map();
            (Array.isArray(message._worldInfoEntries) ? message._worldInfoEntries : []).forEach(entry => {
                if (entry) injectedWorldInfos.set(getDisplayName(entry), getTriggerText(entry));
            });

            const recallCount = Number(message._enhancedMemoryRecallCount) || 0;
            // 附加召回片段不改变原消息的角色，仍保留记忆提示和高亮。
            const isMemory = message.role !== 'system' && isRoleMemoryContextContent(message.content);
            if (isMemory || recallCount > 0) {
                const memoryName = recallCount ? '增强记忆召回' : '角色记忆';
                const memoryTrigger = recallCount ? `已注入 ${recallCount} 条总结` : '已注入';
                injectedWorldInfos.set(memoryName, memoryTrigger);
                if (!triggeredWorldInfos.some(item => item.name === memoryName)) {
                    triggeredWorldInfos.push({ name: memoryName, triggers: memoryTrigger });
                }
            }

            const content = message.tool_calls
                ? JSON.stringify({ content: message.content, tool_calls: message.tool_calls }, null, 2)
                : String(message.content || '');
            let renderedContent = escapeHtml(content);
            Array.from(floorInfo.keys()).sort((a, b) => b.length - a.length).forEach(key => {
                const escapedKey = key.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
                renderedContent = renderedContent.replace(
                    new RegExp(`(${escapedKey})(?![^<]*>)`, 'gi'),
                    '<mark class="bg-yellow-200/80 text-yellow-900 border-b border-yellow-400 font-bold px-0.5 mx-px rounded shadow-sm">$1</mark>'
                );
            });
            // 总结记忆的编号标签和召回片段标签一样高亮，方便对照正文里的引用。
            renderedContent = renderedContent.replace(
                /\[M\d{1,6}\]/g,
                '<mark class="bg-primary-200/80 text-primary-900 border-b border-primary-400 font-bold px-1 rounded shadow-sm">$&</mark>'
            );
            if (isMemory || recallCount > 0) {
                renderedContent = renderedContent.replace(
                    /&lt;\/?(?:enhanced_memory_recall|memory_fragment)\b[\s\S]*?&gt;/g,
                    '<mark class="bg-primary-200/80 text-primary-900 border-b border-primary-400 font-bold px-1 rounded shadow-sm">$&</mark>'
                );
            }

            return {
                role: message.role,
                name: message.name,
                content,
                renderedContent,
                // 用对话里的真实楼层号：记忆压缩会把部分楼层并掉，按顺序重新编号就和简介对不上。
                floor: Number.isFinite(message._contextFloor) ? message._contextFloor : null,
                // 这条消息里世界书正文占的字数，查看器把它从所在消息里拆出来单独统计。
                worldInfoChars: worldInfoContents.reduce((total, text) => total + (content.includes(text) ? text.length : 0), 0),
                // 被记忆替换的楼层（总结和合并标记）也按记忆显示和统计，原文只算没被替换的部分。
                isMemory: isMemory || message._classicMemory === true,
                wiTriggers: Array.from(injectedWorldInfos.entries()).map(([name, triggers]) => ({ name, triggers }))
            };
        });

        return { contextMessages, triggeredWorldInfos };
    };

    const injectContextMessages = ({
        messages,
        worldInfoGroups: groups,
        safeTargetLimit,
        chatOnly = false
    }) => {
        const finalMessages = [...messages];
        const joinEntries = (entries) => entries.map(worldInfoText).join('\n\n');
        // 酒馆预设也能在历史前后或中间添加玩家和助手消息。平台世界书只数实际聊天楼层。
        const isTarget = message => (!chatOnly || Array.isArray(message._sourceIndexes))
            && (message.role === 'user' || message.role === 'assistant');
        if (chatOnly && !finalMessages.some(isTarget)) return finalMessages;
        const findDepthIndex = depth => {
            for (let index = finalMessages.length - 1; index >= safeTargetLimit; index--) {
                if (isTarget(finalMessages[index]) && --depth < 0) return index;
            }
            return safeTargetLimit;
        };
        const latest = role => {
            for (let index = finalMessages.length - 1; index >= 0; index--) {
                const message = finalMessages[index];
                if (message.role === role && isTarget(message)) return message;
            }
        };

        const depthEntries = groups.at_depth;
        depthEntries.sort((a, b) => (a.order || 0) - (b.order || 0));
        depthEntries.forEach(entry => {
            finalMessages.splice(findDepthIndex(entry.depth !== undefined ? entry.depth : 4), 0, {
                role: 'user',
                content: worldInfoText(entry),
                _worldInfoEntries: [entry]
            });
        });

        const userTopEntries = groups.user_top;
        if (userTopEntries.length > 0) {
            const lastUserMessage = latest('user');
            if (lastUserMessage) {
                lastUserMessage.content = `${joinEntries(userTopEntries)}\n\n${lastUserMessage.content}`;
                lastUserMessage._worldInfoEntries = [
                    ...(lastUserMessage._worldInfoEntries || []),
                    ...userTopEntries
                ];
            }
        }

        const assistantTopEntries = groups.assistant_top;
        if (assistantTopEntries.length > 0) {
            const lastAssistantMessage = latest('assistant');
            if (lastAssistantMessage) {
                lastAssistantMessage.content = `${joinEntries(assistantTopEntries)}\n\n${lastAssistantMessage.content}`;
                lastAssistantMessage._worldInfoEntries = [
                    ...(lastAssistantMessage._worldInfoEntries || []),
                    ...assistantTopEntries
                ];
            }
        }
        return finalMessages;
    };

    // [rphub 2.9.053] 只要轮次编号时的轻量索引：不建消息副本、不拼接正文。
    //   轮次只取决于「角色序列」，与正文无关；原来为了拿一个 turn 号，要把整份聊天逐条
    //   toPlainContextMessage，合并同角色消息时还要 join 正文，3099 条约 100ms。而这个
    //   函数会被「视野附近每条消息各调一次」，于是每次滚动都要重建几遍整份快照。
    const buildTurnIndex = (messages, { skipSystem = false } = {}) => {
        const list = Array.isArray(messages) ? messages : [];
        const byIndex = new Int32Array(list.length);
        const turns = [];
        // 第一趟：按「同角色且未禁用合并」切成逻辑消息组。
        const groups = [];
        let current = null;
        for (let index = 0; index < list.length; index++) {
            const message = list[index];
            if (!message || typeof message !== 'object') continue;
            const role = message.role;
            if (skipSystem && role === 'system') continue;
            if (role !== 'user' && role !== 'assistant') { current = null; continue; }
            const preventMerge = message._preventContextMerge === true;
            if (current && current.role === role && current.preventMerge !== true && preventMerge !== true) {
                current.indexes.push(index);
                current.endIndex = index;
                continue;
            }
            current = { role, startIndex: index, endIndex: index, indexes: [index], preventMerge };
            groups.push(current);
        }
        // 第二趟：user 组后面紧跟 assistant 组才算一轮。必须等整组结束再配对，
        //   否则「连续三条 assistant」只把第一条算进轮次，与旧实现不一致。
        let pending = null;
        for (const group of groups) {
            if (group.role === 'user') { pending = group; continue; }
            if (!pending) continue;
            // userIndexes / assistantIndexes 让记忆那一层不必再拿「合并后的消息对象」，
            // sourceIndexes 是与 indexes 同一个数组的别名，兼容旧调用方。
            const indexes = pending.indexes.concat(group.indexes);
            turns.push({
                turn: turns.length + 1,
                startIndex: pending.startIndex,
                endIndex: group.endIndex,
                indexes,
                sourceIndexes: indexes,
                userIndexes: pending.indexes,
                assistantIndexes: group.indexes
            });
            pending = null;
        }
        for (const info of turns) for (const index of info.indexes) byIndex[index] = info.turn;
        // 不在任何轮次里的（system、孤立 user、开头 assistant）与
        // getConversationTurnAtIndexFromSnapshot 的兜底一致：已结束轮次数 + 1。
        let cursor = 0;
        for (let index = 0; index < list.length; index++) {
            if (byIndex[index]) continue;
            while (cursor < turns.length && turns[cursor].endIndex < index) cursor += 1;
            byIndex[index] = cursor + 1;
        }
        return { byIndex, turns };
    };

    window.RPHubContextUtils = {
        appendEnhancedMemoryRecall,
        buildContextViewerState,
        buildConversationTurnSnapshot,
        buildTurnIndex,
        escapeXmlAttribute,
        getConversationTurnAtIndexFromSnapshot,
        getPostprocessedChatMessages,
        indentXmlText,
        injectContextMessages,
        isRoleMemoryContextContent,
        postprocessContextMessages,
        resolveWorldInfoEntries,
        worldInfoText
    };
})();

// --- Story branches ---
(function () {
    const STORY_BRANCH_MAIN_ID = 'main';
    const STORY_BRANCH_SCOPE_SEPARATOR = '__branch__';
    const STORY_BRANCH_CHAT_EXPORT_TYPE = 'rp-hub-branch-chat';
    const STORY_BRANCH_CHAT_EXPORT_VERSION = 1;

    const getStoryBranchScopeId = (characterId, branchId = STORY_BRANCH_MAIN_ID) => {
        if (!characterId || !branchId || branchId === STORY_BRANCH_MAIN_ID) return characterId || null;
        return `${characterId}${STORY_BRANCH_SCOPE_SEPARATOR}${branchId}`;
    };

    const getStoryBranchOwnerId = (scopeId) => String(scopeId || '').split(STORY_BRANCH_SCOPE_SEPARATOR)[0];

    const getConversationBodyLength = (history = []) => history.reduce((total, message) => {
        if (!['user', 'assistant'].includes(message?.role)) return total;
        return total + window.RPHubUtils.parseCot(message.content || '').main.length;
    }, 0);

    const formatStoryBranchWordCount = (count) => {
        const units = Math.max(0, Number(count) || 0) / 10000;
        const decimals = units < 1 ? 2 : units < 100 ? 1 : 0;
        const formatted = units.toFixed(decimals);
        return `${decimals > 0 ? formatted.replace(/\.?0+$/, '') : formatted}W`;
    };

    const createMainStoryBranch = (character) => ({
        id: STORY_BRANCH_MAIN_ID,
        name: '主线',
        parentId: null,
        createdAt: Number(character?.createdAt) || Date.now(),
        updatedAt: Date.now(),
        forkFloor: 0,
        floorCount: 0,
        messageCount: 0,
        wordCount: 0
    });

    const normalizeStoryBranches = (character, saved) => {
        const source = Array.isArray(saved?.branches) ? saved.branches : [];
        const seen = new Set();
        const branches = source.map((branch, index) => {
            const id = String(branch?.id || '').trim();
            if (!id || seen.has(id)) return null;
            seen.add(id);
            const fallbackName = `分支 ${index + 1}`;
            const name = id === STORY_BRANCH_MAIN_ID
                ? '主线'
                : String(branch?.name || fallbackName).trim().replace(/^路线(?=\s*\d+$)/, '分支');
            return {
                id,
                name: name.slice(0, 30),
                parentId: id === STORY_BRANCH_MAIN_ID ? null : String(branch?.parentId || STORY_BRANCH_MAIN_ID),
                createdAt: Number(branch?.createdAt) || Date.now(),
                updatedAt: Number(branch?.updatedAt) || Number(branch?.createdAt) || Date.now(),
                forkFloor: Math.max(0, Number(branch?.forkFloor) || 0),
                floorCount: Math.max(0, Number(branch?.floorCount) || 0),
                messageCount: Math.max(0, Number(branch?.messageCount) || 0),
                wordCount: Math.max(0, Number(branch?.wordCount) || 0)
            };
        }).filter(Boolean);

        if (!seen.has(STORY_BRANCH_MAIN_ID)) branches.unshift(createMainStoryBranch(character));
        const validIds = new Set(branches.map(branch => branch.id));
        branches.forEach(branch => {
            if (branch.id !== STORY_BRANCH_MAIN_ID && !validIds.has(branch.parentId)) {
                branch.parentId = STORY_BRANCH_MAIN_ID;
            }
        });
        return branches;
    };

    const createStoryRouteMap = ({ branches, activeBranchId, selectedBranchId, activeWordCount, activeFloorCount }) => {
        const NODE_WIDTH = 124;
        const NODE_HEIGHT = 64;
        const HORIZONTAL_GAP = 28;
        const LEVEL_GAP = 70;
        const PADDING_X = 28;
        const PADDING_Y = 30;
        const branchesById = new Map(branches.map(branch => [branch.id, branch]));
        const childrenByParent = new Map();
        branches.forEach(branch => {
            const parentId = branch.parentId || null;
            if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
            childrenByParent.get(parentId).push(branch);
        });
        childrenByParent.forEach(children => children.sort((a, b) => a.createdAt - b.createdAt));

        const positions = new Map();
        const visiting = new Set();
        let leafIndex = 0;
        let maxDepth = 0;
        const placeBranch = (branch, depth) => {
            if (positions.has(branch.id)) return positions.get(branch.id).centerX;
            if (visiting.has(branch.id)) return PADDING_X + NODE_WIDTH / 2;
            visiting.add(branch.id);
            maxDepth = Math.max(maxDepth, depth);
            const childCenters = (childrenByParent.get(branch.id) || [])
                .filter(child => child.id !== branch.id)
                .map(child => placeBranch(child, depth + 1));
            const centerX = childCenters.length
                ? childCenters.reduce((total, value) => total + value, 0) / childCenters.length
                : PADDING_X + NODE_WIDTH / 2 + leafIndex++ * (NODE_WIDTH + HORIZONTAL_GAP);
            const y = PADDING_Y + depth * (NODE_HEIGHT + LEVEL_GAP);
            positions.set(branch.id, { x: centerX - NODE_WIDTH / 2, y, centerX, centerY: y + NODE_HEIGHT / 2 });
            visiting.delete(branch.id);
            return centerX;
        };

        const roots = branches
            .filter(branch => !branch.parentId || !branchesById.has(branch.parentId))
            .sort((a, b) => (a.id === STORY_BRANCH_MAIN_ID ? -1 : b.id === STORY_BRANCH_MAIN_ID ? 1 : a.createdAt - b.createdAt));
        roots.forEach(branch => placeBranch(branch, 0));
        branches.forEach(branch => {
            if (!positions.has(branch.id)) placeBranch(branch, 0);
        });

        const collectRouteIds = (startId) => {
            const ids = new Set();
            let branch = branchesById.get(startId);
            while (branch && !ids.has(branch.id)) {
                ids.add(branch.id);
                branch = branchesById.get(branch.parentId);
            }
            return ids;
        };
        const activeRouteIds = collectRouteIds(activeBranchId);
        const selectedRouteIds = collectRouteIds(selectedBranchId);
        const routeColumns = Math.max(1, leafIndex);
        const naturalWidth = PADDING_X * 2 + routeColumns * NODE_WIDTH + (routeColumns - 1) * HORIZONTAL_GAP;
        const width = Math.max(360, naturalWidth);
        const horizontalOffset = (width - naturalWidth) / 2;
        const naturalHeight = PADDING_Y * 2 + (maxDepth + 1) * NODE_HEIGHT + maxDepth * LEVEL_GAP;
        const height = Math.max(170, naturalHeight);
        const verticalOffset = (height - naturalHeight) / 2;
        const nodes = branches.map(branch => {
            const position = positions.get(branch.id);
            const isActive = branch.id === activeBranchId;
            const wordCount = isActive ? activeWordCount : branch.wordCount;
            return {
                ...branch,
                x: position.x + horizontalOffset,
                y: position.y + verticalOffset,
                centerX: position.centerX + horizontalOffset,
                centerY: position.centerY + verticalOffset,
                isActive,
                isSelected: branch.id === selectedBranchId,
                isOnActiveRoute: activeRouteIds.has(branch.id),
                isOnSelectedRoute: selectedRouteIds.has(branch.id),
                floorCount: isActive ? activeFloorCount : branch.floorCount,
                wordCount,
                wordCountText: formatStoryBranchWordCount(wordCount)
            };
        });
        const links = nodes.filter(node => positions.has(node.parentId)).map(node => {
            const parent = positions.get(node.parentId);
            const startX = parent.centerX + horizontalOffset;
            const startY = parent.y + verticalOffset + NODE_HEIGHT;
            const endX = node.centerX;
            const endY = node.y;
            const middleY = (startY + endY) / 2;
            return {
                id: `${node.parentId}-${node.id}`,
                path: `M ${startX} ${startY} C ${startX} ${middleY}, ${endX} ${middleY}, ${endX} ${endY}`,
                isActive: activeRouteIds.has(node.id),
                isSelected: selectedRouteIds.has(node.id)
            };
        });
        return { nodes, links, width, height };
    };

    window.RPHubStoryBranches = {
        STORY_BRANCH_CHAT_EXPORT_TYPE,
        STORY_BRANCH_CHAT_EXPORT_VERSION,
        STORY_BRANCH_MAIN_ID,
        createStoryRouteMap,
        getConversationBodyLength,
        getStoryBranchOwnerId,
        getStoryBranchScopeId,
        normalizeStoryBranches
    };
})();

// --- UI-template utilities ---
(function () {
    const { generateUUID } = window.RPHubUtils;

    const cloneUiObject = (value) => JSON.parse(JSON.stringify(value || {}));
    const cloneUiValue = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    const UI_TEMPLATE_CHANGE_LOG_LIMIT = 50;
    const UI_TEMPLATE_CARRY_SOURCE = 'clear-chat-carry';
    const isEmptyUiTemplateUpdate = value => Object.keys(value).length === 0;

    const stripUiTemplateCodeFence = (value) => {
        const text = String(value || '').trim();
        const fenced = text.match(/^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\s*```$/);
        return (fenced ? fenced[1] : text).trim();
    };

    const inferInitialUiTemplateState = (template = {}, variableState = null) => {
        if (template.initialVariableState && typeof template.initialVariableState === 'object') {
            return cloneUiObject(template.initialVariableState);
        }
        let baseState = cloneUiObject(variableState || template.variableState || template.variables);
        const logs = Array.isArray(template.changeLog) ? [...template.changeLog].sort((a, b) => (a.time || 0) - (b.time || 0)) : [];
        const initializedKeys = new Set();
        logs.forEach(log => {
            Object.entries(log.changes || {}).forEach(([key, change]) => {
                if (!initializedKeys.has(key) && change && Object.prototype.hasOwnProperty.call(change, 'from')) {
                    if (key === '$root') baseState = cloneUiValue(change.from) || {};
                    else baseState = setUiTemplateValue(baseState, key, change.from);
                    initializedKeys.add(key);
                }
            });
        });
        return baseState;
    };

    const normalizeUiTemplate = (template = {}) => {
        const variableState = (template.variableState && typeof template.variableState === 'object')
            ? cloneUiObject(template.variableState)
            : (template.variables && typeof template.variables === 'object'
                ? cloneUiObject(template.variables)
                : (template.initialVariableState && typeof template.initialVariableState === 'object'
                    ? cloneUiObject(template.initialVariableState)
                    : {}));
        return {
            id: template.id || generateUUID(),
            name: template.name || 'UI模板',
            enabled: template.enabled !== false,
            scope: template.scope === 'global' ? 'global' : 'character',
            order: Number.isFinite(Number(template.order)) ? Number(template.order) : 100,
            placement: ['top', 'bottom'].includes(template.placement) ? template.placement : 'bottom',
            htmlTemplate: stripUiTemplateCodeFence(template.htmlTemplate || template.template),
            initialVariableState: inferInitialUiTemplateState(template, variableState),
            variableState,
            variableSchema: (template.variableSchema && (typeof template.variableSchema === 'object' || typeof template.variableSchema === 'string')) ? template.variableSchema : '',
            changeLog: Array.isArray(template.changeLog) ? template.changeLog : [],
            runtimeByCharacter: (template.runtimeByCharacter && typeof template.runtimeByCharacter === 'object') ? cloneUiObject(template.runtimeByCharacter) : {},
            updateMode: template.updateMode || 'merge'
        };
    };

    const sanitizeUiTemplateImportEntry = (template) => {
        const { changeLog, runtimeByCharacter, variableState, model, version, ...cleanTemplate } = template || {};
        if (!cleanTemplate.initialVariableState && !cleanTemplate.variables && variableState && typeof variableState === 'object') {
            cleanTemplate.initialVariableState = cloneUiObject(variableState);
        }
        return cleanTemplate;
    };

    const isUiTemplateObject = (value) => value !== null && typeof value === 'object';
    const splitUiTemplatePath = (path) => String(path || '')
        .trim()
        .replace(/\[(?:'([^']+)'|"([^"]+)"|([^\]]+))\]/g, (_, single, double, bare) => `.${single ?? double ?? String(bare || '').trim()}`)
        .split('.')
        .map(part => part.trim())
        .filter(Boolean);

    const readUiTemplatePath = (source, path) => {
        const normalizedPath = String(path || '').trim();
        if (!normalizedPath || normalizedPath === 'this' || normalizedPath === '.') return source;
        if (isUiTemplateObject(source) && Object.prototype.hasOwnProperty.call(source, normalizedPath)) {
            return source[normalizedPath];
        }
        return splitUiTemplatePath(normalizedPath).reduce((acc, key) => (
            acc !== undefined && acc !== null && acc[key] !== undefined ? acc[key] : undefined
        ), source);
    };

    const getUiTemplateValue = (source, path, context = null) => {
        const expression = String(path || '').trim();
        if (!expression) return undefined;
        if (context) {
            if (expression === 'this' || expression === '.') return context.current;
            if (expression === '@index') return context.index ?? 0;
            if (expression === '@number') return (context.index ?? 0) + 1;
            if (expression === '@first') return (context.index ?? 0) === 0;
            if (expression === '@last') return (context.index ?? 0) === (context.length ?? 0) - 1;
            if (expression === '@key') return context.key ?? context.index ?? '';
            if (expression.startsWith('root.')) return readUiTemplatePath(context.root, expression.slice(5));
            if (expression === 'root') return context.root;
            if (expression.startsWith('../')) {
                let parentContext = context.parentContext;
                let parentPath = expression;
                while (parentPath.startsWith('../')) {
                    parentPath = parentPath.slice(3);
                    if (parentPath.startsWith('../') && parentContext?.parentContext) {
                        parentContext = parentContext.parentContext;
                    }
                }
                const fallbackParent = { root: context.root, current: context.root, parentContext: null };
                return getUiTemplateValue(context.root, parentPath, parentContext || fallbackParent);
            }
            if (context.alias && (expression === context.alias || expression.startsWith(`${context.alias}.`))) {
                return expression === context.alias
                    ? context.current
                    : readUiTemplatePath(context.current, expression.slice(context.alias.length + 1));
            }
            const localValue = readUiTemplatePath(context.current, expression);
            if (localValue !== undefined) return localValue;
        }
        return readUiTemplatePath(source, expression);
    };

    const setUiTemplateValue = (source, path, value) => {
        const expression = String(path || '').trim();
        if (!expression) return source;
        if (expression === '$root' || expression === 'this' || expression === '.') return cloneUiValue(value);
        const root = isUiTemplateObject(source) ? source : {};
        if (Object.prototype.hasOwnProperty.call(root, expression) || !/[.[\]]/.test(expression)) {
            root[expression] = cloneUiValue(value);
            return root;
        }
        const parts = splitUiTemplatePath(expression);
        if (!parts.length) return root;
        let target = root;
        parts.forEach((part, index) => {
            if (index === parts.length - 1) {
                target[part] = cloneUiValue(value);
                return;
            }
            const nextPart = parts[index + 1];
            if (!isUiTemplateObject(target[part])) target[part] = /^\d+$/.test(nextPart) ? [] : {};
            target = target[part];
        });
        return root;
    };

    // Undo the newest recorded edits against the current state. Older edits may have
    // aged out of changeLog; their still-live values do not have to be replayed.
    const rewindUiTemplateState = (template, firstRemovedTurn) => {
        const logs = Array.isArray(template.changeLog) ? template.changeLog : [];
        const removed = logs.filter(log => Number(log?.turn || 0) >= firstRemovedTurn);
        // The earliest retained row can be in the middle of a turn. Do not use its
        // partial inverse as a snapshot for a rewind outside the retained history.
        if (removed.length >= UI_TEMPLATE_CHANGE_LOG_LIMIT
            || removed.some((log, index) => log !== logs[index])) return null;
        let state = cloneUiObject(template.variableState || inferInitialUiTemplateState(template));
        const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
        for (const log of removed) {
            if (!log.changes || typeof log.changes !== 'object' || Array.isArray(log.changes)) return null;
            for (const [key, change] of Object.entries(log.changes).reverse()) {
                const parts = own(state, key) ? [key] : splitUiTemplatePath(key);
                if (!parts.length || parts.some(part => ['__proto__', 'constructor', 'prototype'].includes(part))) return null;
                if (!change || !own(change, 'to')) return null;
                const after = key === '$root' ? state : getUiTemplateValue(state, key);
                if (JSON.stringify(after) !== JSON.stringify(change.to)) return null;
                if (key === '$root') {
                    if (!isUiTemplateObject(change.from)) return null;
                    state = cloneUiObject(change.from);
                } else if (change.fromMissing === true || (own(change, 'from') && change.from === undefined)) {
                    const parent = parts.slice(0, -1).reduce((value, part) => value?.[part], state);
                    if (!parent || Array.isArray(parent)) return null;
                    delete parent[parts[parts.length - 1]];
                } else if (own(change, 'from')) {
                    state = setUiTemplateValue(state, key, change.from);
                } else {
                    // An old JSON log may omit from. Without a marker it cannot
                    // distinguish a missing key from an incomplete export.
                    return null;
                }
            }
        }
        return state;
    };

    const stringifyUiTemplateValue = (value) => {
        if (value === undefined || value === null) return '';
        if (typeof value === 'string') return value;
        if (typeof value === 'object') {
            try {
                return JSON.stringify(value, null, 2);
            } catch (error) {
                return String(value);
            }
        }
        return String(value);
    };

    const escapeUiValue = (value) => stringifyUiTemplateValue(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const createUiTemplateRenderContext = (variables, overrides = {}) => ({
        root: variables,
        current: variables,
        parentContext: null,
        index: 0,
        key: '',
        length: 1,
        alias: '',
        ...overrides
    });

    const renderUiTemplateString = (templateText, variables, context = null) => {
        const activeContext = context || createUiTemplateRenderContext(variables);
        const withArrays = renderUiTemplateEachBlocks(String(templateText || ''), variables, activeContext);
        return withArrays.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, expression) => {
            const key = expression.trim();
            if (!key || key === 'else' || key.startsWith('#') || key.startsWith('/')) return match;
            return escapeUiValue(getUiTemplateValue(variables, key, activeContext));
        });
    };

    const renderUiTemplateEachBlocks = (templateText, variables, context) => {
        let output = templateText;
        const eachBlockPattern = /\{\{\s*#each\s+([^\s}]+)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*\}\}((?:(?!\{\{\s*#each\b)[\s\S])*?)\{\{\s*\/each\s*\}\}/g;
        for (let pass = 0; pass < 50; pass++) {
            let replaced = false;
            output = output.replace(eachBlockPattern, (match, path, alias, body) => {
                replaced = true;
                const value = getUiTemplateValue(variables, path, context);
                const [itemTemplate, emptyTemplate = ''] = body.split(/\{\{\s*else\s*\}\}/i);
                const entries = Array.isArray(value)
                    ? value.map((item, index) => ({ item, key: index, index }))
                    : (isUiTemplateObject(value)
                        ? Object.entries(value).map(([key, item], index) => ({ item, key, index }))
                        : []);
                if (!entries.length) return renderUiTemplateString(emptyTemplate, variables, context);
                return entries.map(({ item, key, index }) => renderUiTemplateString(itemTemplate, variables, createUiTemplateRenderContext(variables, {
                    current: item,
                    parentContext: context,
                    index,
                    key,
                    length: entries.length,
                    alias: alias || ''
                }))).join('');
            });
            if (!replaced) break;
        }
        return output;
    };

    const normalizeNetEasePlayerFrames = (html) => {
        if (!/music\.163\.com\/outchain\/player/i.test(html)) return html;
        // The old widget redirects mobile browsers through HTTP. Change the iframe source
        // before mounting, while leaving the card document and the widget parameters intact.
        const tags = /<!--[\s\S]*?(?:--!?>|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<[!?][^>]*(?:>|$)|<\/?([a-z][^\t\n\f\r "'<>/]*)(?=[\t\n\f\r />])(?:[^"'>]|"[^"]*"|'[^']*')*(?:>|$)/gi;
        const rawText = /^(?:iframe|noembed|noframes|noscript|script|style|textarea|title|xmp)$/;
        const legacyUrl = /^([\t\n\f\r ]*)(?:https?:)?\/\/music\.163\.com(\/outchain\/player)(?=[?#]|[\t\n\f\r ]*$)/i;
        const httpsPlayer = 'https://music.163.com/m/outchain/player';
        const parts = [];
        let cursor = 0;
        for (let token; (token = tags.exec(html)); ) {
            const [tag, name] = token;
            if (!name || tag.startsWith('</') || !tag.endsWith('>')) continue;
            const element = name.toLowerCase();
            if (element === 'iframe') {
                const attributes = /([^\t\n\f\r "'<>/=]+)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)"|'([^']*)'|([^\t\n\f\r >]+)))?/g;
                attributes.lastIndex = '<iframe'.length;
                for (let attr; (attr = attributes.exec(tag)); ) {
                    if (attr[1].toLowerCase() !== 'src') continue;
                    const value = attr[2] ?? attr[3] ?? attr[4] ?? '';
                    const match = legacyUrl.exec(value);
                    if (match && match[2] === '/outchain/player') {
                        const updated = match[1] + httpsPlayer + value.slice(match[0].length);
                        const offset = token.index + attr.index;
                        parts.push(html.slice(cursor, offset), attr[0].replace(value, () => updated));
                        cursor = offset + attr[0].length;
                    }
                    break; // HTML uses the first src attribute when it occurs more than once.
                }
            }
            if (element === 'plaintext') break;
            if (rawText.test(element)) {
                const close = new RegExp(`</${element}(?=[\\t\\n\\f\\r />])`, 'gi');
                close.lastIndex = tags.lastIndex;
                const end = close.exec(html);
                if (!end) break;
                tags.lastIndex = end.index;
            }
        }
        return parts.length ? parts.join('') + html.slice(cursor) : html;
    };

    const htmlIframeSandbox = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-same-origin allow-downloads allow-pointer-lock allow-presentation allow-top-navigation-by-user-activation';

    // Keep the legacy root resets, except for author-sized vertical reading areas.
    // A viewport-height root feeds back into the auto-sizing iframe; keep the reset there.
    const installFrameReading = frameWindow => {
        const { document } = frameWindow;
        const computedStyle = node => frameWindow.getComputedStyle(node);
        const roots = '.container,.reality-panel,.app-container,body>div:first-child,#app';
        const marker = 'data-rphub-frame-reading-height';
        const scrolling = value => /^(auto|scroll)$/.test(value);
        const heightOf = style => style?.getPropertyValue('height') || style?.getPropertyValue('block-size') || '';
        const fixed = value => /^(?:0|[0-9]*\.?[0-9]+(?:px|em|rem|ch|ex|lh|vw|pt))$/i.test(value.trim());
        const retainHeight = () => {
            const candidates = [...document.querySelectorAll(roots)].filter(el => scrolling(computedStyle(el).overflowY));
            if (!candidates.length) return;
            const declarations = new Map(candidates.map(el => [el, [heightOf(el.style)]]));
            const sheetWalk = (sheet, depth = 0) => {
                if (depth > 12) return;
                let rules;
                try { rules = sheet.cssRules; } catch (_) { return; }
                for (const rule of rules || []) {
                    if (rule.selectorText && rule.style) {
                        const height = heightOf(rule.style);
                        if (height) for (const el of candidates) {
                            try { if (el.matches(rule.selectorText)) declarations.get(el).push(height); } catch (_) {}
                        }
                    } else if (rule.styleSheet) sheetWalk(rule.styleSheet, depth + 1);
                    else if (rule.type !== 4 || frameWindow.matchMedia(rule.conditionText).matches) sheetWalk(rule, depth + 1);
                }
            };
            for (const sheet of document.styleSheets) {
                if (sheet.ownerNode?.id !== 'rphub-frame-reset') sheetWalk(sheet);
            }
            for (const [el, values] of declarations) {
                const readable = values.filter(value => value && value !== 'auto');
                el.toggleAttribute(marker, readable.length > 0 && readable.every(fixed));
            }
        };
        const chat = () => frameWindow.frameElement?.closest('.chat-message-scroll');
        frameWindow.addEventListener('DOMContentLoaded', () => { if (chat()) retainHeight(); });
        frameWindow.addEventListener('load', () => { if (chat()) retainHeight(); });

        // The browser often waits for the next stroke to chain across an iframe boundary.
        // Hand off only a vertical stroke that starts close to a real scroll edge.
        const edgeRoom = 40;
        let drag = null, chatGesture = null;
        const removeMove = () => {
            drag?.scroller.removeEventListener('touchmove', move);
            drag = null;
        };
        const end = () => {
            removeMove();
            if (chatGesture) chatGesture.dispatchEvent(new Event('rphub:frame-gesture-end'));
            chatGesture = null;
        };
        function move(event) {
            const state = drag;
            if (!state || event.touches.length !== 1 || event.defaultPrevented || !event.cancelable) return removeMove();
            const touch = event.touches[0];
            const dy = state.y - touch.screenY;
            if (!state.active) {
                const dx = Math.abs(state.x - touch.screenX);
                if (dx >= 8 && dx >= Math.abs(dy)) return removeMove();
                if (Math.abs(dy) < 8) return;
                const innerRoom = dy > 0 ? state.bottom : state.top;
                const outerRoom = dy > 0 ? state.outer.scrollHeight - state.outer.clientHeight - state.outer.scrollTop : state.outer.scrollTop;
                if (innerRoom > edgeRoom || outerRoom <= 1) return removeMove();
                state.active = true;
            }
            const delta = state.lastY - touch.screenY;
            state.lastY = touch.screenY;
            event.preventDefault();
            const before = state.scroller.scrollTop;
            state.scroller.scrollTop += delta;
            const left = delta - (state.scroller.scrollTop - before);
            if (Math.abs(left) >= 1) state.outer.scrollTop += left;
        }
        document.addEventListener('touchstart', event => {
            end();
            const outer = chat();
            if (!outer || event.touches.length !== 1) return;
            chatGesture = outer;
            outer.dispatchEvent(new Event('rphub:frame-gesture-start'));
            const target = event.target;
            if (!target?.closest || target.closest('input,select,textarea,button,[contenteditable],canvas,video')) return;
            const touch = event.touches[0];
            for (let el = target; el && el !== document.body; el = el.parentElement) {
                const style = computedStyle(el);
                if (/^(none|pan-x|pan-left|pan-right)(?: pinch-zoom)?$/.test(style.touchAction)) return;
                const bottom = el.scrollHeight - el.clientHeight - el.scrollTop;
                if (!scrolling(style.overflowY) || el.scrollHeight - el.clientHeight <= 1) continue;
                if ((style.overscrollBehaviorY && style.overscrollBehaviorY !== 'auto') || Math.min(el.scrollTop, bottom) > edgeRoom) return;
                drag = { scroller: el, outer, x: touch.screenX, y: touch.screenY, lastY: touch.screenY, top: el.scrollTop, bottom };
                el.addEventListener('touchmove', move, { passive: false });
                return;
            }
        }, { passive: true });
        document.addEventListener('touchend', end, { passive: true });
        document.addEventListener('touchcancel', end, { passive: true });
        frameWindow.addEventListener('pagehide', end);
    };

    const buildExecutableHtmlDocument = (rawHtml) => {
        const metaViewport = '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">';
        const resetStyle = '<style id="rphub-frame-reset">html,body{margin:0!important;padding:0!important;width:100%!important;height:auto!important;min-height:auto!important;word-wrap:break-word!important;box-sizing:border-box!important;overflow:hidden!important;}::-webkit-scrollbar{display:none;}*,*::before,*::after{box-sizing:inherit!important;}img,video,canvas,svg{max-width:100%!important;height:auto!important;}table{display:block!important;overflow-x:auto!important;max-width:100%!important;}pre{white-space:pre-wrap!important;word-wrap:break-word!important;max-width:100%!important;}.container,.reality-panel,.app-container{max-width:100%!important;width:100%!important;margin:0!important;border-radius:0!important;box-shadow:none!important;border:none!important;min-height:0!important;}body>div:first-child{margin:0!important;max-width:100%!important;min-height:0!important;}#app{min-height:auto!important;}.container:not(:where([data-rphub-frame-reading-height])),.reality-panel:not(:where([data-rphub-frame-reading-height])),.app-container:not(:where([data-rphub-frame-reading-height])),body>div:first-child:not(:where([data-rphub-frame-reading-height])),#app:not(:where([data-rphub-frame-reading-height])){height:auto!important;}.bottom-safe{display:none!important;height:0!important;min-height:0!important;margin:0!important;padding:0!important;}</style>';
        const jqueryScript = '<script src="https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js" defer><\/script>';
        const scriptShim = `
            <script>
                try { window.parent.RPHubUiTemplateUtils?.installFrameReading(window); } catch (_) { /* detached or standalone card */ }
                (function(){
 const proto=HTMLAudioElement.prototype,original=proto.play;
 const attempted=new WeakMap();
 function report(a,err){
  if(!a.isConnected||!a.getAttribute('src')||err.name==='AbortError')return;
  const reason=err.name==='NotAllowedError'?'请点按播放':a.error?.code===3?'音频解码失败':'音源不可用或网络加载失败';
  console.warn('[RPCardAudio]',err.name,a.error?.code||0);
  const el=document.createElement('div');el.textContent='音乐未播放：'+reason;el.setAttribute('role','status');
  el.style.cssText='position:fixed;top:8px;left:5%;max-width:90%;padding:8px 12px;border-radius:12px;background:Canvas;color:CanvasText;z-index:2147483647;pointer-events:none;font-size:14px';
  (document.body||document.documentElement).appendChild(el);setTimeout(()=>el.remove(),4000);
 }
 proto.play=function(){
  const a=this,url=a.src;
  if(!/^https:\\/\\/music\\.163\\.com\\/song\\/media\\/outer\\/url\\?id=\\d{1,16}\\.mp3$/.test(url))return original.call(a);
  const promise=original.call(a);if(!promise||!promise.catch)return promise;
  return promise.catch(err=>{
   if(!a.isConnected||a.src!==url||err.name==='AbortError')throw err;
   if(err.name==='NotAllowedError'||a.error?.code===3||attempted.get(a)===url){report(a,err);throw err}
   attempted.set(a,url);console.info('[RPCardAudio] HTTPS retry',err.name,a.error?.code||0);
   const retry=url+'&rp_audio_retry=1';a.src=retry;
   return original.call(a).catch(failure=>{if(a.src===retry)report(a,failure);throw failure});
  });
 };
})();
window.triggerSlash = function(text) {
                    if (window.parent && window.parent.triggerSlash) window.parent.triggerSlash(text);
                };

                let lastHeight = 0;
                let isUpdating = false;
                let lastScheduledAt = 0;
                let scheduleTimer = null;
                function scheduleUpdateHeight(delay) {
                    var wait = typeof delay === 'number' ? delay : 80;
                    var now = Date.now();
                    if (!scheduleTimer && now - lastScheduledAt >= wait) {
                        lastScheduledAt = now;
                        requestAnimationFrame(updateHeight);
                        return;
                    }
                    if (scheduleTimer) return;
                    scheduleTimer = setTimeout(function() {
                        scheduleTimer = null;
                        lastScheduledAt = Date.now();
                        requestAnimationFrame(updateHeight);
                    }, wait);
                }
                function updateHeight() {
                    if (!window.frameElement || isUpdating) return;
                    isUpdating = true;
                    requestAnimationFrame(function() {
                        var body = document.body;
                        var html = document.documentElement;
                        if (!body || !html) {
                            isUpdating = false;
                            return;
                        }
                        var maxBottom = 0;
                        for (var i = 0; i < body.children.length; i++) {
                            var child = body.children[i];
                            if (child.tagName === 'SCRIPT' || child.tagName === 'STYLE' || child.tagName === 'LINK') continue;
                            var style = window.getComputedStyle(child);
                            if (style.position === 'fixed') continue;
                            var rect = child.getBoundingClientRect();
                            var itemMax = Math.max(rect.bottom, child.offsetTop + child.offsetHeight);
                            if (itemMax > maxBottom) maxBottom = itemMax;
                        }
                        var bodyStyle = window.getComputedStyle(body);
                        var marginBottom = parseFloat(bodyStyle.marginBottom) || 0;
                        var newHeight = Math.max(maxBottom + marginBottom, body.scrollHeight) + 4;
                        if (Math.abs(newHeight - lastHeight) > 0) {
                            lastHeight = newHeight;
                            window.frameElement.style.height = newHeight + 'px';
                        }
                        isUpdating = false;
                    });
                }

                window.addEventListener('load', function() {
                    updateHeight();
                    setTimeout(updateHeight, 200);
                    setTimeout(updateHeight, 1000);
                });
                window.addEventListener('resize', updateHeight);
                window.addEventListener('click', function(event) {
                    var slashTarget = event.target && event.target.closest && event.target.closest('[data-slash]');
                    if (slashTarget) {
                        event.preventDefault();
                        var command = slashTarget.getAttribute('data-slash');
                        if (command) window.triggerSlash(command);
                    }
                    var start = Date.now();
                    var tick = function() {
                        if (Date.now() - start >= 600) return;
                        updateHeight();
                        requestAnimationFrame(tick);
                    };
                    tick();
                });
                window.addEventListener('DOMContentLoaded', function() {
                    document.querySelectorAll('img').forEach(function(img) {
                        img.addEventListener('load', updateHeight);
                    });
                    // 卡片里的记忆引用 [M12]：借父页面同一套处理加角标，点击回到父页面打开判断依据。
                    var citations = window.parent && window.parent.RPHubMemoryCitations;
                    if (citations && citations.decorate(document)) {
                        var citationStyle = document.createElement('style');
                        citationStyle.textContent = citations.frameStyle();
                        document.head.appendChild(citationStyle);
                        document.addEventListener('click', function(event) {
                            var cite = event.target.closest && event.target.closest('.memory-cite, .memory-cite-text');
                            if (cite) citations.open(cite.getAttribute('data-memory-nos'));
                        });
                    }
                    updateHeight();
                });
                if (window.ResizeObserver) {
                    var ro = new ResizeObserver(function() { scheduleUpdateHeight(100); });
                    if (document.body) ro.observe(document.body);
                } else {
                    setInterval(updateHeight, 1000);
                }
                if (document.readyState === 'complete') updateHeight();
            <\/script>
        `;

        const content = normalizeNetEasePlayerFrames(rawHtml || '');
        const trimmed = content.trim();
        if (/^\s*(<!doctype|<html)/i.test(trimmed)) {
            const headRegex = /<head(\s[^>]*)?>/i;
            const htmlRegex = /<html(\s[^>]*)?>/i;
            if (headRegex.test(content)) {
                return content.replace(headRegex, match => match + metaViewport + resetStyle + jqueryScript + scriptShim);
            }
            if (htmlRegex.test(content)) {
                return content.replace(htmlRegex, match => match + '<head>' + metaViewport + resetStyle + jqueryScript + scriptShim + '</head>');
            }
            return metaViewport + resetStyle + jqueryScript + scriptShim + content;
        }

        return `<!DOCTYPE html>
<html>
<head>
${metaViewport}
${resetStyle}
${jqueryScript}
${scriptShim}
</head>
<body>
${content}
</body>
</html>`;
    };

    const createExecutableHtmlIframe = (rawHtml, extraClass) => {
        const iframe = document.createElement('iframe');
        iframe.className = `w-full bg-white block executable-html-frame ${extraClass}`.trim();
        iframe.style.height = 'auto';
        iframe.style.overflow = 'hidden';
        iframe.style.transition = 'height 0.2s ease-out';
        iframe.style.margin = '0';
        iframe.style.padding = '0';
        iframe.setAttribute('scrolling', 'no');
        iframe.setAttribute('sandbox', htmlIframeSandbox);
        iframe.setAttribute('allow', 'clipboard-read; clipboard-write; fullscreen; autoplay; encrypted-media; picture-in-picture');
        iframe.srcdoc = buildExecutableHtmlDocument(rawHtml);
        return iframe;
    };

    const renderExecutableHtmlFrame = (rawHtml, extraClass) => {
        const container = document.createElement('div');
        container.className = 'html-card-container ui-template-frame-container';
        container.style.margin = '0';
        container.style.padding = '0';
        container.style.overflow = 'hidden';
        container.appendChild(createExecutableHtmlIframe(rawHtml, extraClass));
        return container.outerHTML;
    };

    const renderUiTemplateHtml = (template) => {
        if (!template || !template.htmlTemplate) return '';
        const variables = template.variableState || {};
        const html = renderUiTemplateString(stripUiTemplateCodeFence(template.htmlTemplate), variables);
        return renderExecutableHtmlFrame(html, 'ui-template-iframe');
    };

    const stringifyUiSchema = (schema) => {
        if (!schema) return '';
        return typeof schema === 'string' ? schema : JSON.stringify(schema, null, 2);
    };

    const findUiTemplateUpdateBlock = (text) => {
        const source = String(text || '');
        if (!/<ui_template_updates\b/i.test(source)) return null;
        const taggedCandidate = window.RPHubCardUtils.findLastUnprotectedMatch(
            source, /<ui_template_updates\b[^>]*>/i, { includeUiTemplateUpdates: true }
        );
        const taggedTail = taggedCandidate ? source.slice(taggedCandidate.index).trimEnd() : '';
        const tagged = taggedTail.match(/^<ui_template_updates\b[^>]*>([\s\S]*?)(?:<\/ui_template_updates>)?$/i);
        if (tagged) {
            const result = [taggedTail, tagged[1]];
            result.index = taggedCandidate.index;
            return result;
        }
        return null;
    };

    const stripUiTemplateUpdateBlock = (text) => {
        const source = String(text || '');
        const match = findUiTemplateUpdateBlock(source);
        return match ? source.slice(0, match.index).trimEnd() : source;
    };

    const parseUiTemplateUpdates = (rawContent, expectedTemplates = []) => {
        const source = String(rawContent || '').trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
        if (!source) return { updates: [] };
        let parsed;
        try {
            parsed = JSON.parse(source);
        } catch (error) {
            const parseError = new SyntaxError(`JSON变量块格式错误：${error.message}`);
            parseError.jsonSource = source;
            throw parseError;
        }
        if (expectedTemplates.length > 1 && Array.isArray(parsed)
            && parsed.every(item => item && typeof item === 'object' && !Array.isArray(item)
                && typeof item.id === 'string' && Object.prototype.hasOwnProperty.call(item, 'variables'))) {
            return { updates: parsed.map(item => ({ id: item.id.trim(), variables: item.variables })) };
        }
        return { updates: [{ id: '', variables: parsed }] };
    };

    const normalizeUiTemplateUpdateList = (parsed, expectedTemplates = []) => {
        const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
        const isUnsafeKey = key => ['__proto__', 'prototype', 'constructor'].includes(String(key));
        const valueType = value => Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
        const issues = [];
        const updates = isRecord(parsed) && Array.isArray(parsed.updates) ? parsed.updates : [];
        if (!isRecord(parsed) || !Array.isArray(parsed.updates)) issues.push('变量块缺少有效的JSON更新内容');
        if (!issues.length && !updates.length) return updates;
        const templatesById = new Map(expectedTemplates.map(template => [String(template.id), template]));
        const receivedById = new Map();
        updates.forEach((update, index) => {
            const location = '第 ' + (index + 1) + ' 项';
            if (!isRecord(update)) { issues.push(location + '不是有效对象'); return; }
            if (!Object.prototype.hasOwnProperty.call(update, 'variables')) { issues.push(location + '缺少 variables 字段'); return; }
            if (update.variables === null || typeof update.variables !== 'object') { issues.push(location + '的 variables 必须是对象或数组'); return; }
            const unknownFields = Object.keys(update).filter(key => !['id', 'variables'].includes(key));
            if (unknownFields.length) issues.push(location + '包含未定义字段：' + unknownFields.join('、'));
            const explicitId = typeof update.id === 'string' ? update.id.trim() : '';
            const id = explicitId || (expectedTemplates.length === 1 ? String(expectedTemplates[0].id) : '');
            if (!id) { issues.push(expectedTemplates.length > 1 ? location + '缺少模板ID；多模板必须使用JSON数组成员的 id 字段' : location + '缺少有效模板ID'); return; }
            if (!templatesById.has(id)) { issues.push(location + '使用了未知模板ID“' + id + '”'); return; }
            if (!receivedById.has(id)) receivedById.set(id, []);
            receivedById.get(id).push({ variables: update.variables });
        });
        const dynamicSamplesFor = (expected, path, schemaText) => {
            if (!path) return undefined;
            const escaped = String(path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const hasIdMarker = String(schemaText || '').includes(path + '.{id}')
                || String(schemaText || '').includes(path + '{id}');
            const allowsNewKey = new RegExp('新增(?:键|\\s*id)[^\\n]*' + escaped, 'i').test(schemaText);
            if (!hasIdMarker && !allowsNewKey) return undefined;
            return expected.flatMap(Object.values);
        };
        const validateValue = (samples, actual, path, schemaText, unknownNames, invalidNames) => {
            const typedSamples = samples.filter(sample => sample !== null && sample !== undefined);
            if (actual === null && samples.includes(null)) return;
            if (typedSamples.length && !typedSamples.some(sample => valueType(sample) === valueType(actual))) {
                invalidNames.push(path || '$root');
                return;
            }
            if (Array.isArray(actual)) {
                // 所有原始成员共同定义合法字段；空数组不推断成员结构，但仍检查危险键。
                const items = typedSamples.filter(Array.isArray).flat();
                actual.forEach((item, index) => validateValue(items, item, (path || '$root') + '[' + index + ']', schemaText, unknownNames, invalidNames));
                return;
            }
            if (isRecord(actual)) {
                const objects = typedSamples.filter(isRecord);
                Object.entries(actual).forEach(([key, value]) => {
                    if (isUnsafeKey(key)) { unknownNames.push(path ? path + '.' + key : key); return; }
                    const childPath = path ? path + '.' + key : key;
                    let childSamples = objects.filter(object => Object.prototype.hasOwnProperty.call(object, key)).map(object => object[key]);
                    if (!childSamples.length && objects.length) {
                        childSamples = dynamicSamplesFor(objects, path, schemaText);
                        if (childSamples === undefined) { unknownNames.push(childPath); return; }
                    }
                    validateValue(childSamples, value, childPath, schemaText, unknownNames, invalidNames);
                });
            }
        };
        receivedById.forEach((received, id) => {
            const template = templatesById.get(id);
            const label = template.name || id;
            if (received.length > 1) issues.push('模板“' + label + '”重复输出了 ' + received.length + ' 次');
            const unknownNames = [];
            const invalidNames = [];
            // 字段定义不随运行状态缩减；旧模板沿用已有的初始状态推断。
            if (!isEmptyUiTemplateUpdate(received[0].variables)) {
                validateValue([inferInitialUiTemplateState(template)], received[0].variables, '', stringifyUiSchema(template.variableSchema), unknownNames, invalidNames);
            }
            if (unknownNames.length) issues.push('模板“' + label + '”输出了未定义变量：' + unknownNames.join('、'));
            if (invalidNames.length) issues.push('模板“' + label + '”变量类型或结构错误：' + invalidNames.join('、'));
        });
        if (issues.length) throw new Error(issues.join('；'));
        return updates;
    };
    const applyUiTemplateUpdateListToTemplate = (template, updates, { model = '', turn = null, source = 'ai' } = {}) => {
        let fieldCount = 0;
        let changed = false;
        updates.forEach(update => {
            if (!template || !update || typeof update !== 'object') return;
            if (update.id && update.id !== template.id) return;
            if (update.variables === null || typeof update.variables !== 'object' || isEmptyUiTemplateUpdate(update.variables)) return;
            const changes = {};
            const variableEntries = [];
            const collectEntries = (value, path = '') => {
                if (Array.isArray(value) || value === null || typeof value !== 'object') {
                    if (path) variableEntries.push([path, value]);
                    return;
                }
                const entries = Object.entries(value);
                if (!entries.length && path) variableEntries.push([path, value]);
                entries.forEach(([key, child]) => {
                    const childPath = path ? `${path}.${key}` : key;
                    const current = getUiTemplateValue(template.variableState || {}, childPath);
                    if (child && typeof child === 'object' && !Array.isArray(child)
                        && current && typeof current === 'object' && !Array.isArray(current)) collectEntries(child, childPath);
                    else variableEntries.push([childPath, child]);
                });
            };
            if (Array.isArray(update.variables)) variableEntries.push(['$root', update.variables]);
            else collectEntries(update.variables);
            variableEntries.forEach(([key, value]) => {
                const oldValue = key === '$root'
                    ? template.variableState
                    : getUiTemplateValue(template.variableState || {}, key);
                if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
                    template.variableState = setUiTemplateValue(template.variableState || {}, key, value);
                    changes[key] = oldValue === undefined ? { fromMissing: true, to: value } : { from: oldValue, to: value };
                }
            });
            if (Object.keys(changes).length > 0) {
                if (!Array.isArray(template.changeLog)) template.changeLog = [];
                template.changeLog.unshift({
                    id: generateUUID(),
                    time: Date.now(),
                    source,
                    model,
                    turn,
                    changes
                });
                // The carried opening value is a baseline, not a numbered turn.
                const carry = template.changeLog.find(log => log?.turn === 0 && log.source === UI_TEMPLATE_CARRY_SOURCE);
                const recent = template.changeLog.filter(log => log !== carry).slice(0, UI_TEMPLATE_CHANGE_LOG_LIMIT);
                template.changeLog = carry ? [...recent, carry] : recent;
                fieldCount += Object.keys(changes).length;
                changed = true;
            }
        });
        return { changed, fieldCount };
    };

    window.RPHubUiTemplateUtils = {
        UI_TEMPLATE_CARRY_SOURCE,
        applyUiTemplateUpdateListToTemplate,
        cloneUiObject,
        createExecutableHtmlIframe,
        installFrameReading,
        findUiTemplateUpdateBlock,
        inferInitialUiTemplateState,
        normalizeNetEasePlayerFrames,
        normalizeUiTemplate,
        normalizeUiTemplateUpdateList,
        parseUiTemplateUpdates,
        renderUiTemplateHtml,
        rewindUiTemplateState,
        sanitizeUiTemplateImportEntry,
        setUiTemplateValue,
        stringifyUiSchema,
        stripUiTemplateUpdateBlock
    };
})();

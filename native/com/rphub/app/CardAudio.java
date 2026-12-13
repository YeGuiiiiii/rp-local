package com.rphub.app;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;

public final class CardAudio {
 static final Pattern RETRY=Pattern.compile("https://music[.]163[.]com/song/media/outer/url[?]id=([0-9]{1,16})[.]mp3&rp_audio_retry=1");
 static URL secure(String location) throws Exception {
  URI u=new URI(location);
  if(!("http".equalsIgnoreCase(u.getScheme())||"https".equalsIgnoreCase(u.getScheme()))||u.getHost()==null||!u.getHost().matches("[a-zA-Z0-9-]+[.]music[.]126[.]net")||u.getPort()!=-1||u.getRawUserInfo()!=null||u.getFragment()!=null||!u.getRawPath().endsWith(".mp3"))throw new IOException("unavailable or unsupported redirect");
  return new URL("https"+location.substring(location.indexOf(':')));
 }
 static HttpsURLConnection open(URL url,String agent,String range) throws IOException {
  HttpsURLConnection c=(HttpsURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(4500);c.setReadTimeout(7500);c.setUseCaches(false);
  c.setRequestProperty("Accept-Encoding","identity");if(agent!=null)c.setRequestProperty("User-Agent",agent);if(range!=null)c.setRequestProperty("Range",range);return c;
 }
 public static WebResourceResponse intercept(WebResourceRequest req){
  if(req==null||req.isForMainFrame()||!"GET".equals(req.getMethod()))return null;
  Matcher match=RETRY.matcher(req.getUrl().toString());if(!match.matches())return null;
  HttpsURLConnection conn=null;
  try{
   String agent=null,range=null;
   for(Map.Entry<String,String> h:req.getRequestHeaders().entrySet()){
    if("User-Agent".equalsIgnoreCase(h.getKey()))agent=h.getValue();
    if("Range".equalsIgnoreCase(h.getKey())&&h.getValue().matches("bytes=[0-9]{1,16}-[0-9]{0,16}"))range=h.getValue();
   }
   conn=open(new URL("https://music.163.com/song/media/outer/url?id="+match.group(1)+".mp3"),agent,range);
   int code=conn.getResponseCode();if(code!=301&&code!=302&&code!=307&&code!=308)throw new IOException("no redirect");
   URL next=secure(conn.getHeaderField("Location"));conn.disconnect();conn=open(next,agent,range);code=conn.getResponseCode();
   String type=conn.getContentType();if((code!=200&&code!=206)||type==null||!(type.startsWith("audio/")||type.startsWith("application/octet-stream")))throw new IOException("no audio");
   Map<String,String> headers=new HashMap<String,String>();for(String name:new String[]{"Content-Length","Content-Range","Accept-Ranges"}){String value=conn.getHeaderField(name);if(value!=null)headers.put(name,value);}
   if(code==206&&!headers.containsKey("Content-Range"))throw new IOException("missing range");headers.put("X-Content-Type-Options","nosniff");headers.put("Cache-Control","no-store");
   final HttpsURLConnection stream=conn;
   return new WebResourceResponse("audio/mpeg",null,code,code==206?"Partial Content":"OK",headers,new FilterInputStream(stream.getInputStream()){
    public void close() throws IOException{try{super.close();}finally{stream.disconnect();}}
   });
  }catch(Exception ex){if(conn!=null)conn.disconnect();android.util.Log.w("RPCardAudio","HTTPS audio retry unavailable: "+ex.getClass().getSimpleName());return new WebResourceResponse("text/plain","UTF-8",502,"Unavailable",null,new ByteArrayInputStream(new byte[0]));}
 }
}

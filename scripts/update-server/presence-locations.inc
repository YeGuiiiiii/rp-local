# Include only in the existing HTTPS server block, leaving APK download locations alone.
location = /presence/v1/ping {
    access_log off;
    error_log /dev/null crit;
    client_max_body_size 128;
    client_body_timeout 4s;
    limit_req zone=rp_presence_ping burst=180 nodelay;
    limit_req_status 429;
    proxy_connect_timeout 2s;
    proxy_send_timeout 4s;
    proxy_read_timeout 4s;
    proxy_pass_request_headers off;
    proxy_set_header Host $proxy_host;
    proxy_set_header Connection close;
    proxy_set_header Origin $http_origin;
    proxy_set_header Content-Type $http_content_type;
    proxy_pass http://127.0.0.1:8791;
}

location = /presence/v1/count {
    access_log off;
    error_log /dev/null crit;
    client_max_body_size 128;
    limit_req zone=rp_presence_count burst=8 nodelay;
    limit_req_status 429;
    proxy_connect_timeout 2s;
    proxy_send_timeout 4s;
    proxy_read_timeout 4s;
    proxy_pass_request_headers off;
    proxy_pass_request_body off;
    proxy_set_header Content-Length "";
    proxy_set_header Host $proxy_host;
    proxy_set_header Connection close;
    proxy_set_header Origin $http_origin;
    proxy_set_header Authorization $http_authorization;
    proxy_set_header Access-Control-Request-Method $http_access_control_request_method;
    proxy_pass http://127.0.0.1:8791;
}

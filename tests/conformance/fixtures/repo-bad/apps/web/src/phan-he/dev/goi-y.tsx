// SC-DEV-1 KHÔNG bắt: địa chỉ mẫu trong ô cài đặt chỉ là chữ cho quản trị đọc — máy chủ API gọi tới, trình duyệt thì không.
export const o = (key: string, label: string, hint: string, placeholder: string) => ({ key, label, hint, placeholder });
export const truong = [o('lokiUrl', 'Địa chỉ Loki', 'Cùng máy docker: http://loki:3100', 'http://loki:3100'), o('promUrl', 'Prometheus', 'Số đo', 'http://127.0.0.1:9090')];

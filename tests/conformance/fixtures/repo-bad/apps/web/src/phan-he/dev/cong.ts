// SC-DEV-1: trình duyệt gọi thẳng Prometheus chỉ qua cổng, không có đường API của Loki — vẫn phải bắt.
export const so = () => fetch('http://127.0.0.1:9090/api/v1/query?query=up');

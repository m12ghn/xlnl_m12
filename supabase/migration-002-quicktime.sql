-- Cho tải clip .mov chọn từ iPhone
update storage.buckets set allowed_mime_types = array['image/jpeg','video/mp4','video/webm','video/quicktime'] where id = 'xlnl-media';

INSERT INTO dish_catalog (name, category, is_active) VALUES
  ('Cơm gà xối mỡ', 'Cơm', true),
  ('Cơm tấm sườn nướng', 'Cơm', true),
  ('Cơm rang dưa bò', 'Cơm', true),
  ('Cơm chay thập cẩm', 'Cơm', true),
  ('Bún bò Huế', 'Bún', true),
  ('Bún đậu mắm tôm', 'Bún', true),
  ('Bún chả', 'Bún', true),
  ('Bún riêu cua', 'Bún', true),
  ('Mì trộn gà xé', 'Mì', true),
  ('Mì Quảng', 'Mì', true),
  ('Phở bò tái', 'Phở', true),
  ('Phở gà', 'Phở', true),
  ('Bánh mì trứng', 'Bánh mì', true),
  ('Bánh mì thịt nướng', 'Bánh mì', true),
  ('Trà đào cam sả', 'Đồ uống', true),
  ('Cà phê sữa đá', 'Đồ uống', true),
  ('Nước ép dưa hấu', 'Đồ uống', false)
ON CONFLICT (category, name) DO NOTHING;

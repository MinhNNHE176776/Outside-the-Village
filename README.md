# Outside Village

Demo game desktop dùng nhân vật tiny/chibi và map rừng dựng theo mẫu trong cuộc trò chuyện.

## Chơi ngay

Bản online: https://la-phong-village-111.gildedcoconut257.chatgpt.site


Mở `la-phong-offline.html` bằng Chrome, Edge hoặc Firefox. File này chứa toàn bộ mã và hình ảnh, không cần mạng hoặc cài đặt.

Hoặc chạy bản nhiều file bằng Node.js:

```sh
npm start
```

Truy cập `http://localhost:3000`. Phần chơi không có thư viện phụ thuộc, không cần `npm install`.

## Vòng chơi

1. **Ở nhà:** phân công bếp lửa, lò rèn, chòi canh. Mỗi 14–20 giây có một lượt sản xuất. Nhấn thu hoạch để nhận tài nguyên và buff cho chuyến đi kế tiếp. Nghỉ một ngày tốn 20 vàng và hoàn thành thêm một lượt ở mỗi công trình có người.
2. **Đồng hành:** An là nhân vật chính cố định, đi cùng tối đa 2 đồng đội. Có 32 nhân vật trong bộ asset. Mỗi người có 1 sở trường ở nhà, 2 kỹ năng chủ động và 1 bị động khi chiến đấu. Người đi ải không đồng thời làm việc ở nhà.
3. **Chiêu mộ:** mời 1 lần tốn 100 tinh thạch, 5 lần tốn 450. Tỉ lệ R/SR/SSR là 60/30/10%. Mỗi tối đa 8 lời mời đảm bảo SSR. Gặp lại nhân vật tăng gắn kết (tối đa 5), hoàn 20 tinh thạch. Không sử dụng tiền thật.
4. **Nâng cấp:** tốn 80 × cấp hiện tại vàng, 3 gỗ và 1 quặng. Cấp tối đa 10. Mỗi cấp tăng công và máu; gắn kết thêm 4% công và máu mỗi bậc.
5. **Thám hiểm:** 3 ải có độ khó tăng dần, mỗi ải 3 đợt và 1 thủ lĩnh, dùng bản đồ rừng chung. Thắng nhận vàng, tinh thạch, thức ăn, gỗ và quặng. Thua không mất nhân vật; thức ăn vào ải không hoàn lại.

## Điều khiển desktop

- WASD hoặc phím mũi tên: di chuyển An.
- Click trên đất: đi đến vị trí đó.
- 1–2: kỹ năng của An; 3–4 và 5–6: kỹ năng của hai đồng đội.
- Đánh thường tự động khi có mục tiêu trong tầm.
- Có nút tự dùng skill, tạm dừng và rút lui.
- Né vòng đỏ trước cú giậm đất của thủ lĩnh.

## Tiến trình và dữ liệu

Tiến trình lưu trong localStorage trên trình duyệt hiện tại. Có nút chơi lại từ đầu trong Cách chơi. Đây là demo một người chơi; chưa có tài khoản, máy chủ, đồng bộ giữa thiết bị hay mua hàng. Sản xuất khi mở lại được cộng tối đa 5 phút vắng mặt.

Art nhân vật, nền rừng và công trình là các bản dựng trong cuộc trò chuyện theo phong cách tham khảo. Animation nhân vật dùng các pose raster, chưa phải rig vector/Spriter. Map là ảnh nền với vùng di chuyển được khai báo trong mã, chưa phải file Tiled.

## Kiểm tra

`test-demo.cjs` dùng Playwright kiểm tra kinh tế, độc quyền phân công/đi ải, roll và bảo hiểm SSR, lưu tiến trình, buff, di chuyển, tạm dừng, thắng ải, nhận thưởng và mở khóa. Môi trường phát triển hiện tại dùng Chromium tại `/usr/bin/chromium`; sửa đường dẫn trong test nếu chạy trên máy khác. Cần cài Playwright để chạy test.

`python build_offline.py` đóng gói lại HTML offline và ZIP từ các file hiện có.


## NPC trong trại và VFX

Toàn bộ nhân vật đã gặp tự đi lại, tránh công trình, ghé chỗ làm, nghỉ chân và chào nhau. Người canh gác có các điểm đi tuần. Đổi phân công cập nhật đích đến; sinh hoạt trang trí không thay đổi sản lượng hay tài nguyên.

VFX có vệt chém theo hướng đánh, tên bay, quả cầu phép, tia sét, vụn băng/đá, lá, lửa cháy, hồi máu, giáp chắn, chớp trúng đòn và tan biến khi hạ quái. RNG thẩm mỹ độc lập với roll và chiến đấu; có giới hạn hiệu ứng, đóng băng đúng khi tạm dừng.

Tùy chỉnh `assets/data/camp-vfx.json`; build sẽ xuất lại `ambience-config.js`. `window.__demo.camp()` và `window.__demo.effects()` cung cấp trạng thái phục vụ kiểm thử; `window.__demo.setAIDebug(true)` hiển thị đường đi và vật cản.

## Native Codex skills

Hai skill đã chuyển đổi nằm trong `.agents/skills/game-studio/` và `.agents/skills/skill-router/`. Chúng là bản hướng dẫn/workflow native cho Codex, không dùng hook, status line, model hay công cụ riêng của Claude Code. Nguồn và commit gốc nằm trong `skills-import.json` và provenance của từng skill. Các bản Claude gốc được giữ riêng làm tham khảo, không phải skill native tự chạy.

`game-studio` hướng dẫn quick-spec, AI, VFX và kiểm tra game. `skill-router/scripts/route.py` gợi ý chọn skill không cần thư viện ngoài. Khi dùng ở dự án khác, chép hai thư mục vào `.agents/skills/` của dự án đó và đọc SKILL.md tương ứng.


## Điều khiển ở nhà

Mặc định bạn điều khiển An. Dùng WASD hoặc phím mũi tên để đi, hoặc click lên đất để tìm đường đến đó. Click lên một cư dân hoặc dùng danh sách dưới map để đổi nhân vật điều khiển. Vòng sáng và nhãn “Bạn” đánh dấu người đang được chọn.

Nhấn “Để AI tự đi” để nhân vật trở lại sinh hoạt/làm việc tự động. Chỉ AI của người được chọn tạm dừng; những cư dân khác vẫn tự đi lại. Điều khiển trực tiếp không thay đổi phân công, đội hình hay sản lượng công trình.


## Bản đồ rừng mở rộng

Thế giới có kích thước logic 2400×2400, gấp 4 diện tích bản cũ 1200×1200. Bốn vùng gồm Outside Village (tây bắc), Rừng Hoa Gió (đông bắc), Bờ Suối Trong (tây nam) và Phế Tích Rêu (đông nam). Giữ nguyên vị trí ba công trình và công việc ở trại.

- Nhân vật đang được điều khiển có thể khám phá các đường nối giữa bốn vùng bằng WASD hoặc click đất.
- Minimap cho biết vị trí và khung nhìn; click minimap để đi đến nơi đó.
- Phím **M** hoặc nút **Toàn bản đồ** đổi giữa toàn cảnh và camera theo nhân vật.
- **Về trại** ra lệnh đi bộ về trại. Trả một nhân vật ở xa cho AI cũng khiến người đó tìm đường về trước khi tiếp tục sinh hoạt.
- Hồ nước, vách rừng và công trình được chặn bằng dữ liệu điều hướng. Cư dân tự do vẫn sinh hoạt quanh trại.

`assets/forest.webp` là ảnh nền thế giới 2400×2400. `assets/forest-camp.webp` giữ bản nền cũ. `assets/data/camp-vfx.json` chứa vùng đi được và vật cản. `assets/data/expanded-world.tmj` là bản xuất Tiled dạng image layer + collision objects; đây không phải một tileset địa hình được vẽ lại thành từng ô. Tile/grid logic là 24 pixel. Bản xuất được kiểm tra JSON, chưa mở kiểm tra bằng ứng dụng Tiled.

`window.__demo.world()` cung cấp vùng hiện tại và camera; `worldRoute()` cho phép kiểm tra đường nối. Test mới: `node test-world-map.cjs`.

## Home dạng làng nhìn chéo

Home mở mặc định ở chế độ ngắm toàn làng, với sáu công trình: đại sảnh, bếp, lò rèn, tháp canh, kho tiếp tế và nhà huấn luyện. Art công trình dựng mới theo góc nhìn chéo, viền đậm và màu sắc cùng bộ nhân vật tiny. Bếp/lò rèn/tháp canh giữ nguyên cơ chế phân công, sản xuất và buff. Ba công trình còn lại hiện mang tính trang trí.

Các nhân vật đã chiêu mộ xuất hiện tự động trong Home, đi dạo, làm việc, nghỉ và trò chuyện. Người chưa mở khóa không xuất hiện. Bạn vẫn chọn một người để điều khiển và trả lại AI bằng nút cũ. Nút **Ngắm toàn làng** đưa camera về bố cục làng; minimap và bốn khu rừng vẫn hoạt động. Nhấn lên phần thân/mái công trình để mở phân công hoặc xem mô tả.

Dữ liệu công trình/footprint nằm trong `assets/data/camp-vfx.json`, art trong `assets/building-*.webp` và `assets/home-map.webp`. Test: `node test-village.cjs`. Bản này giữ catalog 32 đồng đội hiện có của demo; bộ asset xuất riêng 111 nhân vật chưa tự động thay đổi danh sách chiêu mộ hay tỷ lệ roll.

## Đi ải nhiều phòng

Mỗi màn hiện là một hầm ngục 3540×1920 với sáu phòng nối bằng hành lang: ba phòng quái thường, hai phòng tiên phong và phòng boss cuối. Cổng tiến chỉ mở khi dọn hết quái trong phòng. Dùng WASD/click đất để đi, hoặc bấm **Sang phòng tiếp / E** sau khi dọn phòng; nút này tìm đường đi bộ thật, không dịch chuyển tức thời. Đồng đội theo đường đi qua hành lang. Sơ đồ góc dưới hiển thị phòng hiện tại và phòng đã dọn.

Quái rơi vàng/nguyên liệu; tiên phong và boss có thêm tinh thạch/quặng. Nhặt khi ở gần; sau khi dọn phòng, chiến lợi phẩm còn lại tự hút về đội. Mỗi lần nhặt được cộng và lưu ngay vào kho. Thua, rút lui hoặc tải lại vẫn giữ phần đã nhặt. Đánh bại boss và dọn hết sáu phòng mới nhận thưởng hoàn màn và mở khóa màn kế tiếp. Thưởng hoàn màn chỉ nhận một lần cho mỗi chuyến đi.

Nhân vật còn sống hồi 8% HP sau mỗi phòng. Sát thương, hồi máu, khiên và HP được làm tròn về số nguyên khi áp dụng. Hồi phục liên tục tích lũy thời gian lẻ rồi cộng nguyên đơn vị để không bị phụ thuộc FPS. Không làm tròn thời gian di chuyển hay cooldown nội bộ.

Test mới: `node test-dungeon.cjs` (đội đủ người thắng, solo không chuẩn bị có thể thua; loot khi thua/rút lui vẫn giữ; không nhận trùng; tạm dừng và số nguyên). Phần đi ải trong các mục cũ “3 đợt” đã được thay bằng cơ chế sáu phòng mô tả tại đây.

## Giao diện chiến đấu desktop toàn màn

Khi vào ải, canvas phủ toàn bộ viewport. Menu tính năng, tài nguyên, HP, skill và túi đồ nằm nổi trên cảnh; cột menu, header và footer ngoài game được ẩn trong trận. Mỗi nhân vật hiện hai skill chủ động và tên bị động ở đáy màn, luôn bấm được mà không cuộn trang. Có nút Toàn màn để dùng fullscreen của trình duyệt khi được hỗ trợ.

Đã bỏ minimap đi ải, thanh tiến trình phòng, nhãn đếm phòng, nút sang phòng, phím E và pad di chuyển điện thoại. Tự đi qua cổng đã mở bằng WASD/phím mũi tên hoặc click đất. Sáu phòng và cơ chế khóa/mở cổng vẫn giữ nguyên. Các chỉ dẫn E/minimap trong mục đi ải cũ được thay bởi hướng dẫn này.

Menu Đồng hành, Túi đồ và Cách chơi mở bảng nổi, tạm dừng trận và tiếp tục khi đóng. Ở nhà/Chiêu mộ đưa ra xác nhận rút lui, giữ chiến lợi phẩm đã nhặt rồi mở đúng trang ở làng. Giao diện Home cũ được khôi phục sau khi kết thúc chuyến đi. Test mới: `node test-battle-hud.cjs`.

## Home toàn màn và HUD gọn

Home và chiến đấu đều phủ viewport. Home mặc định chỉ còn tài nguyên, Lên đường, Menu và bộ chọn nhân vật nhỏ. Đã bỏ sidebar/header/footer ngoài cảnh, khung chào, thời tiết, census thường trực, minimap, bảng công trình và các hướng dẫn phủ map. Click công trình mở bảng phân công/thu hoạch; Menu có Đồng hành, Chiêu mộ, Công trình, bản đồ thế giới, camera, nghỉ ngày và trợ giúp. Bản đồ chỉ mở khi yêu cầu; click điểm đến rồi tự đóng, nhân vật vẫn đi bộ thật qua thế giới.

Trong ải, dãy menu bên trái và thanh hướng dẫn đã được bỏ. Các chức năng nằm trong nút Menu duy nhất; mở menu tạm dừng và đóng để tiếp tục. HP của từng thành viên được đặt ngay trong thẻ skill tương ứng, trên hai kỹ năng, cùng chân dung, tên và bị động. Không còn dãy HP trùng ở góc trên. Test mới: `node test-clean-ui.cjs`; các test giao diện dùng `test-ui.cjs` để thao tác menu và bảng công trình mới.

## Art thế giới đồng bộ

Toàn bộ bốn vùng dùng cùng một nền `assets/forest.webp` 2400×2400 được vẽ lại theo style người dùng chọn: cỏ xanh vàng/olive, đường đất vàng nhạt, cây tròn và thông, đá xám ấm, nét viền đậm và mảng cel-shading gọn. Không còn nền Home hình chữ nhật vẽ đè lên rừng cũ; cả cảnh chơi và bản đồ mở từ Menu dùng một nguồn ảnh. `assets/home-map.webp` hiện chỉ giữ làm ảnh style tham khảo, không được tải hay vẽ trong runtime.

Các đường và vật cản cũ vẫn giữ; thêm hai dải đi được nhỏ để khớp đoạn đường đất uốn sang phía đông. File Tiled dùng một image layer cùng collision/route data tương ứng. Công trình, NPC, kinh tế và tiến trình không thay đổi.


## Icon minh họa trên màn chơi

Bộ 36 icon nguyên bản dùng khung gỗ, đinh đồng và nét viền đậm trong `assets/ui-icons.webp`, tọa độ từng hình ở `assets/data/ui-icons.json`. Home hiện trực tiếp 10 chức năng theo hai cột; chiến đấu có Đồng hành, Chiêu mộ, Túi đồ, trợ giúp, về làng và các nút tự động/toàn màn/tạm dừng. Không cần mở Menu. Tài nguyên và nguyên tố của skill dùng cùng bộ icon. Nhãn ngắn, tooltip, trạng thái chọn và badge số lượng được giữ để thao tác rõ ràng. HP vẫn ở trên skill của từng nhân vật. Các mô tả Menu ở phần lịch sử trên đã được thay bằng dock icon này.

Kiểm tra bổ sung: `node test-illustrated-icons.cjs` kiểm tra bản HTML tự chứa khi chặn mạng, icon tài nguyên và giữ hình khi đổi camera.


## Phạm vi mã nguồn

Repo chứa toàn bộ mã nguồn và asset đang dùng trong game, bản HTML offline, test và hướng dẫn Codex đã chuyển đổi. Các liên kết thư mục riêng của workspace, gói ZIP tải xuống và kho sprite thử nghiệm ngoài game không được đưa vào repo. Asset runtime đã có sẵn; `prepare_assets.py` là script tham khảo cho pipeline xuất sprite ban đầu. Các nguồn toolkit gốc và revision được ghi trong `skills-import.json`.

## Sinh tồn dị giới & phong cách gothic vẽ tay (2D Hand-Drawn Dark Whimsical)

Phiên bản mở rộng chuyển toàn bộ thế giới, công trình, nhân vật, icon và giao diện sang tông **2D hand-drawn cartoon dark whimsical / gothic** (nét mực sketchy, gạch bóng crosshatching, chất giấy cũ và bảng màu trầm kiểu *Don't Starve Together*), kết hợp vòng chơi sinh tồn mở rộng địa bàn:

- **Đống lửa trại & chu kỳ Ngày / Hoàng hôn / Đêm:** Đồng hồ mặt trời xoay theo chu kỳ (`120s/ngày` trong `assets/data/camp-vfx.json`). Khi hoàng hôn và ban đêm buông xuống, bóng tối bao phủ bản đồ và chỉ được chiếu sáng quanh **Đống lửa trại** (`assets/campfire.webp`), bếp/lò rèn, đèn lồng nhân vật và các **Tiền đồn** (`assets/outpost.webp`) đã giải phóng.
- **Ba chỉ số sinh tồn:** **Lửa trại** (tiếp `2 gỗ`), **No bụng** (chia `2 thức ăn`) và **Tinh thần** (tự hồi cạnh lửa ban ngày, giảm khi trời tối hoặc thiếu lửa/thức ăn; dưới 40% xuất hiện viền bóng tối). Sinh tồn không tự động tiêu thụ kho đồ khi người chơi đứng yên.
- **Sương mù dị giới & Mở rộng 4 vùng đất:** Khởi đầu tại **Trại Tàn Tro**; ba vùng **Rừng Sương Xám**, **Đầm Suối Đen** và **Phế Tích Cổ Đen** bị che phủ bởi sương mù và khóa đường đi. Hạ Thủ lĩnh từng ải để xua sương mù, dựng tiền đồn sáng đèn, giải cứu người lạc đường gia nhập trại, mở khóa điểm nhặt tài nguyên hàng ngày (`forage`) và nhận **cống nạp mỗi ngày** khi nhấn **Qua đêm**.
- **Pipeline art tái lập được:** `production/art/original-backup/` lưu bản gốc; chạy `python3 restyle_dst.py` để tái tạo toàn bộ asset theo phong cách gothic/ink và trích xuất `campfire.webp` / `outpost.webp`. Kiểm tra mới: `node test-survival-expansion.cjs`.


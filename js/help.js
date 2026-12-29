// 使い方と更新履歴。アプリと一緒に配られるので、アプリが新しくなると内容も新しくなる。
// 機能を変えたら NEWS の先頭に追記する(追記がないと make_sw.py が止まる)。ツールを足したら TOOLH にも足す(ないとテストが失敗する)。
export const NEWS = [ // f: 項目ごとの図の名前(figs.js の FIG)
  { v: '1.15', d: '2026-12-29', ja: ['ページ一覧に「全選択」と各ページのチェック欄を付けました。まとめて回転・削除・抜き出しができます'], vi: ['Danh sách trang có “Chọn tất cả” và ô đánh dấu từng trang, xoay, xóa, tách nhiều trang cùng lúc'], f: ['psel'] },
  { v: '1.14', d: '2026-12-29', ja: ['「図面を参照」を追加。図面の文字・線・円を押すと、寸法や文字の高さが分かります', '2つを選ぶと、間隔や縁端距離を測れます。同じ大きさ・色で書くこともできます', '色の意味を図面の上に表示し、よく使う言葉を1回で書けるようにしました', 'ファイル名を「日付_図面名(担当)」で自動で付けます', '文字とボタンの大きさ、左利き用の配置、自分の写真の背景を選べます'], vi: ['Thêm “Tra cứu bản vẽ”: chạm vào chữ, nét, vòng tròn để xem kích thước và chiều cao chữ', 'Chọn hai đối tượng để đo khoảng cách. Có thể viết cùng cỡ và màu', 'Hiện ý nghĩa màu trên bản vẽ, ghi từ hay dùng bằng một lần chạm', 'Tự đặt tên tệp: ngày_tên bản vẽ(phụ trách)', 'Chọn được cỡ chữ và nút, bố trí tay trái, ảnh nền của bạn'], f: ['refer', 'gap', 'mean', 'fname', 'ksize'] },
  { v: '1.13', d: '2026-12-29', ja: ['「デザイン」で、画面の色20種類と背景の柄18種類を選べるようにしました', 'ボタンの形、文字の形、明るさも変えられます。図面や保存したPDFは変わりません'], vi: ['Mục “Giao diện”: chọn 20 màu màn hình và 18 họa tiết nền', 'Đổi được cả hình nút và độ sáng. Bản vẽ và PDF đã lưu không thay đổi'], f: ['design', 'dparts'] },
  { v: '1.12', d: '2026-12-29', ja: ['保存の画面と「…」メニューから印刷できるようにしました。ページも選べます'], vi: ['In được từ màn hình lưu và menu “…”, có thể chọn trang'], f: ['print'] },
  { v: '1.11', d: '2026-12-29', ja: ['手書きのメモを画像で並べ、文字を入れて一覧にできるようにしました(「…」→「メモの一覧を作る」)', '一覧に、図面から読み取った図面番号が入るようにしました', '選んだ色の書き込みだけを抜き出して出図できます'], vi: ['Xếp ghi chú viết tay thành ảnh, nhập chữ và lập danh sách (“…” → “Lập danh sách ghi chú”)', 'Danh sách có số bản vẽ đọc tự động từ bản vẽ', 'Có thể xuất riêng các ghi chú có màu đã chọn'], f: ['mlist', 'dno', 'mcolor'] },
  { v: '1.10', d: '2026-12-29', ja: ['文字と線の重なり、文字どうしの重なり、欄からのはみ出しを探せるようにしました(「…」→「重なり・ずれをチェック」)', '寸法の数字と、図に描かれた長さの食い違いを探せるようにしました', '確認して選んだ所に、雲マークとメモを自動で付けられます'], vi: ['Tìm chỗ chữ đè lên nét, chữ đè lên nhau, chữ tràn khỏi ô (“…” → “Kiểm tra chồng chéo, sai lệch”)', 'Tìm chỗ số kích thước khác với chiều dài vẽ trên hình', 'Tự thêm hình mây và ghi chú vào những chỗ bạn đã chọn'], f: ['overlap', 'mism', 'imemo'] },
  { v: '1.9', d: '2026-12-29', ja: ['使い方と更新履歴を、図で見て分かる形に作り直しました', 'ツールの説明に、描いたときの見本を付けました'], vi: ['Làm lại hướng dẫn và lịch sử cập nhật bằng hình minh họa', 'Thêm hình mẫu cho từng công cụ'], f: ['guide', 'tools'] },
  { v: '1.8', d: '2026-12-29', ja: ['色・種類・ページの条件で書き込みを選び、PDFに出図できるようにしました(「…」→「条件を選んで出図」)', '修正箇所に番号を付け、場所の画像と内容の一覧を先頭に付けられるようにしました'], vi: ['Chọn ghi chú theo màu, loại, trang để xuất PDF (“…” → “Xuất bản vẽ theo điều kiện”)', 'Đánh số chỗ cần sửa và thêm danh sách có ảnh vị trí và nội dung ở đầu'], f: ['issue', 'ilist'] },
  { v: '1.7', d: '2026-12-29', ja: ['サイトを開いたときに、パスワードを入力するようにしました', '自分の端末では、次回からの入力を省くこともできます'], vi: ['Cần nhập mật khẩu khi mở trang', 'Trên máy của mình có thể chọn không cần nhập ở lần sau'], f: ['lock', 'skip'] },
  { v: '1.6', d: '2026-12-29', ja: ['日本語とベトナム語を切り替えられるようにしました', '使い方と更新履歴をアプリの中で見られるようにしました', 'ベトナム語の文字を、図面とPDFに正しく出せるようにしました'], vi: ['Có thể chuyển giữa tiếng Nhật và tiếng Việt', 'Xem hướng dẫn và lịch sử cập nhật ngay trong ứng dụng', 'Chữ tiếng Việt hiển thị đúng trên bản vẽ và trong PDF'], f: ['langs', 'guide', 'vntext'] },
  { v: '1.5', d: '2026-12-29', ja: ['「戻る・進む」を「移動/書く」の上に置き、どちらもドラッグで動かせるようにしました'], vi: ['Đặt nút “Hoàn tác / Làm lại” phía trên “Di chuyển / Vẽ”; cả hai đều kéo đi được'], f: ['undo'] },
  { v: '1.4', d: '2026-12-29', ja: ['チェックリストを登録し、図面の先頭に付けられるようにしました', '指1本で上下左右に動かせる切替と、横に払うページ送りを追加しました', 'スマホで横のパネルが見えない不具合を直しました'], vi: ['Lưu danh sách kiểm tra và thêm vào đầu bản vẽ', 'Thêm chế độ di chuyển bằng 1 ngón và vuốt ngang để chuyển trang', 'Sửa lỗi không thấy bảng bên trên điện thoại'], f: ['ckadd', 'swipe', 'panel'] },
  { v: '1.3', d: '2026-12-29', ja: ['文字ツールでドラッグすると入力欄が出ない不具合を直しました'], vi: ['Sửa lỗi không hiện ô nhập khi kéo bằng công cụ chữ'], f: ['textdrag'] },
  { v: '1.2', d: '2026-12-29', ja: ['線の不透明度、線の端の形、塗りと模様を追加しました', 'バーの移動とツールの並べ替えができるようにしました', '定規、図面への吸着、しおり、リンク、墨消し、CSV出力などを追加しました'], vi: ['Thêm độ đậm nét, hình đầu đường, màu tô và họa tiết', 'Có thể di chuyển thanh và sắp xếp công cụ', 'Thêm thước, bắt điểm, dấu trang, liên kết, bôi đen che, xuất CSV…'], f: ['lineopts', 'sort', 'magnet'] },
  { v: '1.0', d: '2026-12-29', ja: ['最初の版を公開しました'], vi: ['Phát hành phiên bản đầu tiên'], f: ['write'] },
];
export const HELP = [ // [項目, 説明, ベトナム語の項目, 説明, 図の名前(figs.js の FIG)]
  { t: ['基本の流れ', 'Các bước cơ bản'], l: [
    ['1. PDFを開く', '最初の画面で「PDFを開く」を押します。書き込みは自動でこの端末に残ります', '1. Mở PDF', 'Nhấn “Mở PDF” ở màn hình đầu. Ghi chú được tự động lưu trên máy này', 'open'],
    ['2. 書き込む', 'ツールを選んで書きます。色・太さ・不透明度は下のバーで変えます', '2. Ghi chú', 'Chọn công cụ rồi vẽ. Đổi màu, độ dày, độ đậm ở thanh phía dưới', 'write'],
    ['3. 保存する', '右上の「保存」でPDFにします。ほかのPDFソフトでも見られます', '3. Lưu', 'Nhấn “Lưu” ở góc trên bên phải để tạo PDF. Xem được bằng phần mềm PDF khác', 'save'],
    ['パスワード', '開くたびに入力します。「この端末では次回から入力を省く」で省略、最初の画面の「鍵をかける」で元に戻せます', 'Mật khẩu', 'Nhập mỗi lần mở. Chọn “Lần sau không cần nhập trên máy này” để bỏ qua; nhấn “Khóa lại” ở màn hình đầu để yêu cầu nhập lại', 'lock']] },
  { t: ['指・ペン・マウスの操作', 'Thao tác bằng ngón tay, bút, chuột'], l: [
    ['「移動/書く」', '指1本の動作を切り替えます。ドラッグで好きな場所へ動かせます', '“Di chuyển / Vẽ”', 'Đổi thao tác của 1 ngón tay. Kéo để đặt ở chỗ tùy ý', 'mode'],
    ['「戻る/進む」', '直前の操作を取り消し・やり直します。これもドラッグで動かせます', '“Hoàn tác / Làm lại”', 'Hủy hoặc làm lại thao tác vừa rồi. Cũng kéo đi được', 'undo'],
    ['移動で横に払う', '前後のページへ移ります(ページの横幅が画面に収まっているとき)', 'Vuốt ngang khi di chuyển', 'Sang trang trước / sau (khi chiều ngang trang vừa màn hình)', 'swipe'],
    ['指2本', '移動と拡大・縮小', 'Hai ngón tay', 'Di chuyển và phóng to / thu nhỏ', 'pinch'],
    ['長押し・右クリック', '円形メニューを開きます', 'Nhấn giữ / chuột phải', 'Mở menu tròn', 'hold'],
    ['ペンを止める', '線は直線に、囲みは円・四角に整います', 'Giữ yên bút', 'Nét thành đường thẳng, vòng kín thành tròn / chữ nhật', 'still'],
    ['ペンの消しゴム側・横ボタン', '消しゴム・囲んで選択になります', 'Đầu tẩy / nút bên của bút', 'Thành tẩy / khoanh chọn', 'penend'],
    ['連続線・面積', '点をタップし、最後の点をもう一度タップすると終わります', 'Đường gấp khúc, diện tích', 'Chạm từng điểm, chạm lại điểm cuối để kết thúc', 'tapend'],
    ['マウス', 'ホイールでスクロール、Ctrl+ホイールで拡大、スペース+ドラッグで移動', 'Chuột', 'Lăn để cuộn, Ctrl+lăn để phóng, Space+kéo để di chuyển', 'mouse'],
    ['キーボード', 'Ctrl+Z/Y 取り消し・やり直し、Ctrl+C/V/D コピー・貼り付け・複製、Shift 水平垂直・正方形', 'Bàn phím', 'Ctrl+Z/Y hoàn tác / làm lại, Ctrl+C/V/D sao chép / dán / nhân bản, Shift giữ ngang dọc / hình vuông', 'keys']] },
  { t: ['バーとツールの並べ替え', 'Thanh và sắp xếp công cụ'], l: [
    ['バーの点々(⠿)', 'ドラッグで移動、タップで固定する位置を選びます', 'Các chấm (⠿) trên thanh', 'Kéo để di chuyển, chạm để chọn chỗ cố định', 'grip'],
    ['ページをまとめて回転・削除', '右上のページ一覧で「全選択」か、各ページの左上にチェックを入れて「回転」などを押します。チェックがないときは表示中のページだけに効きます', 'Xoay, xóa nhiều trang', 'Trong danh sách trang, chọn “Chọn tất cả” hoặc đánh dấu từng trang rồi nhấn “Xoay”… Nếu không đánh dấu, chỉ áp dụng cho trang đang xem', 'psel'],
    ['ツールの並べ替え', '「…」メニューから開きます。ドラッグで順番、タップで出し入れ', 'Sắp xếp công cụ', 'Mở từ menu “…”. Kéo để đổi thứ tự, chạm để hiện / cất', 'sort'],
    ['星のボタン', '今の色・太さなどをお気に入りとしてバーに置きます', 'Nút ngôi sao', 'Đặt màu, độ dày hiện tại lên thanh làm mục yêu thích', 'star']] },
  { t: ['チェックリスト', 'Danh sách kiểm tra'], l: [
    ['登録', '最初の画面の「チェックリスト」で、1行に1項目ずつ書きます。■で始めると見出しです', 'Tạo', 'Ở “Danh sách kiểm tra” màn hình đầu, mỗi dòng ghi một mục. Bắt đầu bằng ■ là tiêu đề', 'ckedit'],
    ['図面に付ける', '「…」→「チェックリスト」→「先頭に追加」。自動で付ける設定もあります', 'Thêm vào bản vẽ', '“…” → “Danh sách kiểm tra” → “Thêm vào đầu”. Có thể đặt tự động thêm', 'ckadd'],
    ['項目をタップ', '良 → 要修正 → 対象外 → 未 と変わります。備考欄のタップか長押しで備考を入力', 'Chạm vào mục', 'Đạt → Cần sửa → Không áp dụng → Chưa kiểm. Chạm cột ghi chú hoặc nhấn giữ để nhập ghi chú', 'cktap'],
    ['ほかの端末で使う', '共有ボタンでファイルにし、別の端末の「ファイルから登録」で読み込みます', 'Dùng trên máy khác', 'Nhấn nút chia sẻ để xuất tệp, rồi chọn “Đăng ký từ tệp” trên máy khác', 'ckshare']] },
  { t: ['図面を参照', 'Tra cứu bản vẽ'], l: [
    ['文字・線・円を押す', 'ツールの「図面を参照」を選んで押します。文字の高さ・幅、線の長さ・太さ、円の直径、色が出ます', 'Chạm vào chữ, nét, vòng tròn', 'Chọn “Tra cứu bản vẽ” rồi chạm. Hiện chiều cao, bề rộng chữ, chiều dài, độ dày nét, đường kính và màu', 'refer'],
    ['間隔を測る', '「もう1つ選んで間隔を測る」のあと、別の線か円を押します。孔から板の端までの距離も測れます', 'Đo khoảng cách', 'Nhấn “Chọn thêm để đo khoảng cách” rồi chạm nét hoặc vòng tròn khác. Đo được từ lỗ đến mép tấm', 'gap']] },
  { t: ['色と言葉・使いやすさ', 'Màu, từ và bố trí'], l: [
    ['色の意味', '「…」→「色の意味」。赤は修正、青は確認済みのように決めると、図面の上に出ます', 'Ý nghĩa màu', '“…” → “Ý nghĩa màu”. Ví dụ đỏ là sửa, xanh là đã kiểm tra; hiện ngay trên bản vẽ', 'mean'],
    ['よく使う言葉', '「文字」の中の「よく使う言葉」。言葉を選び、図面を押すと書けます。言葉は自由に変えられます', 'Từ hay dùng', 'Trong nhóm “Chữ”. Chọn từ rồi chạm bản vẽ để ghi. Có thể tự sửa danh sách', 'word'],
    ['ファイル名', '「…」→「設定」で担当の名前を入れると「261229_図面名(担当)」の形になります', 'Tên tệp', 'Nhập tên phụ trách trong “…” → “Cài đặt”, tên tệp sẽ là “261229_tên bản vẽ(phụ trách)”', 'fname'],
    ['大きさと左利き', '「設定」で文字とボタンの大きさを選べます。左利き用の配置は「…」からも変えられます', 'Cỡ chữ và tay trái', 'Chọn cỡ chữ và nút trong “Cài đặt”. Bố trí tay trái đổi được từ “…”', 'ksize']] },
  { t: ['画面のデザイン', 'Giao diện'], l: [
    ['自分の写真を背景に', '「デザイン」→「写真を選ぶ」。最初の画面だけに出ます。写真は端末の外へ送りません', 'Dùng ảnh của bạn làm nền', '“Giao diện” → “Chọn ảnh”. Chỉ hiện ở màn hình đầu và không gửi ra ngoài', 'photo'],
    ['色と柄を選ぶ', '最初の画面の「デザイン」、または「…」→「デザイン」。押すとすぐ画面が変わり、「これにする」で決まります', 'Chọn màu và họa tiết', 'Mục “Giao diện” ở màn hình đầu, hoặc “…” → “Giao diện”. Chạm là đổi ngay, nhấn “Dùng mẫu này” để lưu', 'design'],
    ['形と明るさ', 'ボタンの形、文字の形、明るさも選べます。端末ごとに好きなデザインにできます', 'Hình dạng và độ sáng', 'Chọn được hình nút và độ sáng. Mỗi máy có thể đặt giao diện riêng', 'dparts']] },
  { t: ['保存・共有・計測', 'Lưu, chia sẻ, đo'], l: [
    ['重なり・ずれをチェック', '「…」から開きます。線や文字の重なり、欄からのはみ出しを探し、拡大した画像の一覧で見せます', 'Kiểm tra chồng chéo, sai lệch', 'Mở từ “…”. Tìm chỗ chữ đè lên nét hoặc chữ khác, chữ tràn khỏi ô, rồi hiện danh sách ảnh phóng to', 'overlap'],
    ['寸法と長さの食い違い', '図の縮尺を自動で読み取り、数字と描かれた長さを比べます。わざと縮めて描いた図も出ることがあります', 'Kích thước khác chiều dài vẽ', 'Tự đọc tỷ lệ của hình rồi so số với chiều dài vẽ. Hình cố ý vẽ rút ngắn cũng có thể bị báo', 'mism'],
    ['見つけた所にメモを付ける', '一覧で正しいものだけを選ぶと、雲マークとメモが付きます。1回の「戻る」で全部取り消せます。スキャンした図面は調べられません', 'Ghi chú vào chỗ tìm được', 'Chọn những chỗ đúng trong danh sách để thêm hình mây và ghi chú. Bấm “Hoàn tác” một lần là bỏ hết. Không kiểm tra được bản quét', 'imemo'],
    ['印刷する', '保存のボタン→「印刷する」、または「…」→「印刷」。書き込みも一緒に出ます。iPhone・iPadは次の画面で「プリント」を選びます', 'In', 'Nút lưu → “In”, hoặc “…” → “In”. Ghi chú cũng được in. Trên iPhone, iPad hãy chọn “In” ở màn hình tiếp theo', 'print'],
    ['手書きメモを文字にする', '「…」→「メモの一覧を作る」。メモの画像を見ながら文字を入れます。iPadやSurfaceは手書き入力も使えます。画像を押すと全体と字の部分が切り替わります', 'Chuyển ghi chú viết tay thành chữ', '“…” → “Lập danh sách ghi chú”. Nhìn ảnh và nhập chữ. iPad, Surface có thể viết tay để nhập. Chạm ảnh để đổi giữa toàn bộ và phần chữ', 'mlist'],
    ['図面番号', '右下の表題欄から自動で読み取ります。違うときは一覧の欄で直せます。別の色の斜線で消したメモは「済」になります', 'Số bản vẽ', 'Tự đọc từ khung tên góc dưới bên phải, sai thì sửa ngay trong ô. Ghi chú bị gạch chéo bằng màu khác được coi là “đã xong”', 'dno'],
    ['指定した色だけを出図', '「メモの一覧を作る」と「条件を選んで出図」で色を選ぶと、その色の書き込みだけが残ります', 'Chỉ xuất màu đã chọn', 'Chọn màu trong “Lập danh sách ghi chú” hoặc “Xuất bản vẽ theo điều kiện”: chỉ ghi chú màu đó được giữ lại', 'mcolor'],
    ['条件を選んで出図', '「…」から開きます。赤だけ、文字だけなどを選んでPDFにします', 'Xuất bản vẽ theo điều kiện', 'Mở từ “…”. Chọn chỉ màu đỏ, chỉ chữ… để tạo PDF', 'issue'],
    ['修正箇所の番号と一覧', '「条件を選んで出図」で付きます。図面の番号と先頭の一覧が対応します。近くの書き込みは1か所にまとまります', 'Số và danh sách chỗ cần sửa', 'Có khi “Xuất bản vẽ theo điều kiện”. Số trên bản vẽ khớp với danh sách ở đầu. Ghi chú gần nhau gộp thành một chỗ', 'ilist'],
    ['焼き込んで書き出し', '書き込みを動かせない形のPDFにします', 'Xuất cố định', 'Tạo PDF mà ghi chú không di chuyển được', 'flat'],
    ['計測', '先に縮尺を設定します。分からないときは「図面上で合わせる」で寸法の分かる線を指定', 'Đo', 'Đặt tỷ lệ trước. Nếu không rõ, chọn “Căn trên bản vẽ” và chỉ một đường đã biết kích thước', 'scale'],
    ['図面の扱い', '図面はこの端末の中だけで扱い、外部へは送りません', 'Xử lý bản vẽ', 'Bản vẽ chỉ được xử lý trong máy này, không gửi ra ngoài', 'local']] },
];
export const TOOLH = {
  hand: ['指1本やマウスで図面を動かす。タップで付箋・リンク・音声を開く', 'Di chuyển bản vẽ. Chạm để mở giấy ghi chú, liên kết, ghi âm'], select: ['書き込みをタップで選び、動かす・直す', 'Chạm để chọn ghi chú rồi di chuyển, chỉnh sửa'], lasso: ['囲んだ書き込みをまとめて選ぶ', 'Khoanh để chọn nhiều ghi chú'],
  pen: ['手書きする。筆圧・ボールペン・カリグラフィーを選べる', 'Vẽ tay. Chọn bút lực nhấn, bút bi hoặc thư pháp'], hl: ['下が透ける太い線を引く', 'Kẻ nét dày trong suốt'], eraser: ['書き込みを消す。1本ごと、またはなぞった所だけ', 'Xóa ghi chú: cả nét hoặc chỉ chỗ tẩy'],
  text: ['タップかドラッグで文字を入れる', 'Chạm hoặc kéo để nhập chữ'], callout: ['矢印で場所を示す文字を入れる', 'Nhập chữ có mũi tên chỉ vị trí'], note: ['小さな付箋を置き、内容を書く', 'Đặt giấy ghi chú nhỏ và viết nội dung'], ck: ['タップした所にチェックの印を付ける', 'Đặt dấu tích tại chỗ chạm'], audio: ['音声を録音して図面に置く(最長3分)', 'Ghi âm và đặt lên bản vẽ (tối đa 3 phút)'], link: ['Webページやほかのページへのリンクを置く', 'Đặt liên kết đến trang web hoặc trang khác'],
  line: ['まっすぐな線。線種・端の形・不透明度を変えられる', 'Đường thẳng. Đổi được kiểu nét, hình đầu đường, độ đậm'], arrow: ['矢印を引く', 'Kẻ mũi tên'], polyline: ['点を順にタップして折れ線を引く', 'Chạm từng điểm để kẻ đường gấp khúc'], curve: ['点を順にタップして、なめらかな曲線を引く', 'Chạm từng điểm để kẻ đường cong'],
  rect: ['ドラッグで四角を描く', 'Kéo để vẽ chữ nhật'], ellipse: ['ドラッグで円・だ円を描く', 'Kéo để vẽ hình tròn / elip'], tri: ['ドラッグで三角形を描く', 'Kéo để vẽ tam giác'], rtri: ['ドラッグで直角三角形を描く', 'Kéo để vẽ tam giác vuông'], diamond: ['ドラッグでひし形を描く', 'Kéo để vẽ hình thoi'], penta: ['ドラッグで五角形を描く', 'Kéo để vẽ ngũ giác'], hex: ['ドラッグで六角形を描く', 'Kéo để vẽ lục giác'], star: ['ドラッグで星を描く', 'Kéo để vẽ ngôi sao'], barrow: ['ドラッグで太い矢印を描く', 'Kéo để vẽ mũi tên khối'], polygon: ['点を順にタップして多角形を描く', 'Chạm từng điểm để vẽ đa giác'],
  cloud: ['修正箇所などを雲の形で囲む', 'Khoanh chỗ cần sửa bằng hình mây'], cloudpoly: ['点を順にタップして、自由な形の雲で囲む', 'Chạm từng điểm để khoanh mây tự do'], 't-hl': ['図面の文字をなぞって色を付ける', 'Kéo qua chữ để tô sáng'], 't-ul': ['図面の文字に下線を引く', 'Gạch chân chữ trong bản vẽ'], 't-sq': ['図面の文字に波線を引く', 'Gạch lượn sóng dưới chữ'], 't-st': ['図面の文字に取り消し線を引く', 'Gạch ngang chữ'], 't-copy': ['図面の文字をコピーする', 'Sao chép chữ trong bản vẽ'],
  'm-dist': ['2点間の長さを測る', 'Đo chiều dài giữa 2 điểm'], 'm-path': ['折れ線の合計の長さを測る', 'Đo tổng chiều dài đường gấp khúc'], 'm-rect': ['四角で囲んだ面積を測る', 'Đo diện tích hình chữ nhật'], 'm-area': ['多角形の面積を測る', 'Đo diện tích đa giác'], 'm-angle': ['3点を指定して角度を測る', 'Chọn 3 điểm để đo góc'], 'm-count': ['タップした数を数える', 'Đếm số lần chạm'],
  refer: ['図面の文字や線を押すと、大きさ・長さ・色が分かる', 'Chạm chữ hoặc nét để xem kích thước, chiều dài, màu'], word: ['選んだ言葉を、押した所に書く', 'Ghi từ đã chọn vào chỗ chạm'],
  stamp: ['承認・確認済などの印や日付印を押す', 'Đóng dấu phê duyệt, xác nhận hoặc dấu ngày'], image: ['写真や画像を置く', 'Đặt ảnh lên bản vẽ'], laser: ['説明用の光る線。数秒で消える', 'Nét sáng để trình bày, tự biến mất'], shot: ['囲んだ範囲を画像にして、貼り付け・保存する', 'Chụp vùng chọn thành ảnh để dán hoặc lưu'], redact: ['見せたくない所を黒く塗る。保存時に下の内容ごと消える', 'Bôi đen chỗ cần giấu. Khi lưu, nội dung bên dưới bị xóa'],
};

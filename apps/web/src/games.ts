export interface GameInfo {
  /** Tên thư mục trong public/assets/ và khóa nội bộ của game. */
  id: string;
  /** Đường dẫn của trang game: /<slug>. */
  slug: string;
  name: string;
  tagline: string;
  available: boolean;
  /** Tiêu đề trang (thẻ <title>), chưa kèm tên site. */
  title: string;
  /** Mô tả trang cho công cụ tìm kiếm và khi chia sẻ, khoảng 150 ký tự. */
  description: string;
  /** Đoạn giới thiệu hiển thị dưới bàn chơi. */
  intro: string[];
  /** Tóm tắt cách chơi; phải khớp với luật mà game đang áp dụng. */
  howTo: string[];
}

/** Danh mục game của sảnh. */
export const GAMES: GameInfo[] = [
  {
    id: 'caro',
    slug: 'co-caro',
    name: 'Cờ Caro',
    tagline: 'Năm quân liên tiếp, chặn hai đầu',
    available: true,
    title: 'Cờ Caro — chơi với máy hoặc hai người trên trình duyệt',
    description:
      'Chơi cờ caro bàn 15×15 ngay trên trình duyệt: đấu với máy ba mức độ khó hoặc hai người cùng một máy, theo luật caro Việt Nam chặn hai đầu.',
    intro: [
      'Cờ caro là trò chơi hai người quen thuộc với học trò Việt Nam: hai bên lần lượt đặt quân X và O lên bàn kẻ ô, ai xếp được năm quân liên tiếp trước thì thắng.',
      'Ở đây bạn chơi trên bàn 15×15, đấu với máy ở ba mức Dễ, Vừa, Khó hoặc chơi hai người trên cùng một máy. Luật mặc định là caro Việt Nam: chuỗi năm quân bị chặn cả hai đầu thì không thắng. Các biến thể luật khác chọn được trong phần Cài đặt.',
    ],
    howTo: [
      'Bàn 15×15 ô. Hai bên lần lượt đặt một quân vào ô trống, X đi trước.',
      'Quân đã đặt không di chuyển và không bị ăn.',
      'Luật mặc định (caro Việt Nam): thắng khi có đúng 5 quân liên tiếp và không bị chặn cả hai đầu; mép bàn tính là một đầu chặn; chuỗi 6 quân trở lên không thắng.',
      'Chuỗi được tính theo hàng ngang, hàng dọc và hai đường chéo.',
      'Bàn đầy mà không ai thắng thì hòa.',
    ],
  },
  {
    id: 'o-an-quan',
    slug: 'o-an-quan',
    name: 'Ô Ăn Quan',
    tagline: 'Rải sỏi, ăn dân, ăn quan',
    available: true,
    title: 'Ô Ăn Quan — trò chơi dân gian Việt Nam, chơi với máy hoặc hai người',
    description:
      'Chơi ô ăn quan ngay trên trình duyệt: rải sỏi, ăn dân, ăn quan theo luật dân gian. Đấu với máy ba mức độ khó hoặc hai người cùng một máy.',
    intro: [
      'Ô ăn quan là trò chơi dân gian của trẻ em Việt Nam, chỉ cần một bàn kẻ ô và ít sỏi. Hai người lần lượt bốc sỏi trong một ô của mình rồi rải đi, tính toán để ăn được nhiều dân và quan hơn đối thủ.',
      'Bản trên VNPlay giữ cách chơi quen thuộc: rải liên tiếp, ăn liên hoàn, vay dân khi hết quân, và có thể bật luật quan non trong phần Cài đặt. Bạn đấu với máy ở ba mức độ khó hoặc chơi hai người trên cùng một máy.',
    ],
    howTo: [
      'Bàn có 10 ô dân, mỗi ô 5 dân, và 2 ô quan ở hai đầu, mỗi ô 1 quan. Quan có giá trị bằng nhiều dân.',
      'Đến lượt, bạn chọn một ô có dân bên phía mình, bốc hết và rải lần lượt mỗi ô một dân theo chiều trái hoặc phải, kể cả vào ô quan.',
      'Rải xong, nếu ô kế tiếp là ô dân có quân thì bốc lên rải tiếp; nếu là ô quan có quân thì hết lượt.',
      'Nếu ô kế tiếp rỗng và ô sau đó có quân thì ăn toàn bộ ô đó. Cứ cách một ô rỗng lại có ô có quân thì ăn tiếp. Hai ô rỗng liền nhau thì hết lượt.',
      'Đầu lượt mà cả 5 ô bên mình đều rỗng thì phải rải lại mỗi ô một dân từ số dân đã ăn; thiếu thì vay của đối thủ và trả lại bằng điểm cuối ván.',
      'Ván kết thúc khi cả hai ô quan hết quân. Dân còn lại bên nào về bên đó; ai nhiều điểm hơn thì thắng.',
    ],
  },
  {
    id: 'xiangqi-chess',
    slug: 'co-tuong',
    name: 'Cờ Tướng',
    tagline: 'Chiếu bí Tướng đối phương',
    available: true,
    title: 'Cờ Tướng — chơi với máy hoặc hai người trên trình duyệt',
    description:
      'Chơi cờ tướng ngay trên trình duyệt, không cần cài đặt: đấu với máy ba mức độ khó hoặc hai người cùng một máy, có hoàn tác nước đi.',
    intro: [
      'Cờ tướng là môn cờ hai người phổ biến bậc nhất ở Việt Nam. Mỗi bên điều khiển 16 quân gồm Tướng, Sĩ, Tượng, Xe, Pháo, Mã và Tốt trên bàn chia đôi bởi một con sông, tìm cách chiếu bí Tướng đối phương.',
      'Trên VNPlay bạn đấu với máy ở ba mức Dễ, Vừa, Khó hoặc chơi hai người trên cùng một máy, cầm quân Đỏ hoặc Đen. Bản này dùng luật giải trí: chưa phân xử đuổi dai và chưa áp dụng đầy đủ luật thi đấu, nên hợp để luyện tập và chơi vui hơn là thi đấu xếp hạng.',
    ],
    howTo: [
      'Đỏ đi trước. Quân đặt trên giao điểm; thắng khi chiếu bí Tướng đối phương.',
      'Tướng đi một bước ngang hoặc dọc trong cung; Sĩ đi một bước chéo trong cung. Hai Tướng không được đối mặt nhau trên cùng một cột mà không có quân chắn giữa.',
      'Tượng đi chéo hai bước, không qua sông, bị cản khi có quân ở giữa. Mã đi hình chữ L, bị cản khi có quân đứng sát theo hướng đi thẳng.',
      'Xe đi ngang dọc tùy ý. Pháo đi như Xe nhưng khi ăn phải nhảy qua đúng một quân.',
      'Tốt tiến từng bước; qua sông rồi được đi ngang, không bao giờ lùi.',
      'Không được đi nước để Tướng mình bị chiếu. Hết nước đi hợp lệ là thua.',
      'Một thế cờ lặp lại 3 lần thì hòa, riêng bên chiếu liên tục trong suốt vòng lặp thì thua. Sau 50 nước mỗi bên không ăn quân thì hòa.',
    ],
  },
  {
    id: 'chess',
    slug: 'co-vua',
    name: 'Cờ Vua',
    tagline: 'Chiếu hết Vua đối phương',
    available: true,
    title: 'Cờ Vua — chơi với máy hoặc hai người trên trình duyệt',
    description:
      'Chơi cờ vua ngay trên trình duyệt: đủ luật nhập thành, bắt tốt qua đường, phong cấp. Đấu với máy ba mức độ khó hoặc hai người cùng một máy.',
    intro: [
      'Cờ vua là môn cờ hai người chơi trên bàn 8×8 ô. Mỗi bên có 16 quân gồm Vua, Hậu, Xe, Tượng, Mã và Tốt; mục tiêu là chiếu hết Vua đối phương.',
      'Bản trên VNPlay áp dụng đủ các nước đặc biệt: nhập thành, bắt tốt qua đường và phong cấp, cùng các luật hòa như hết nước đi, lặp thế cờ và luật 50 nước. Bạn đấu với máy ở ba mức độ khó hoặc chơi hai người trên cùng một máy, cầm quân Trắng hoặc Đen.',
    ],
    howTo: [
      'Trắng đi trước. Thắng khi chiếu hết: Vua đối phương bị chiếu và không còn nước nào thoát.',
      'Vua đi một ô mọi hướng. Hậu đi ngang, dọc, chéo tùy ý. Xe đi ngang dọc. Tượng đi chéo. Mã đi hình chữ L và nhảy qua được quân khác.',
      'Tốt tiến một ô (hai ô ở nước đầu tiên), ăn chéo về phía trước. Tới hàng cuối thì phong thành Hậu, Xe, Tượng hoặc Mã.',
      'Bắt tốt qua đường: khi Tốt đối phương vừa tiến hai ô và đứng ngang Tốt của bạn, bạn được ăn chéo vào ô nó vừa đi qua, chỉ ngay ở nước kế tiếp.',
      'Nhập thành: Vua đi hai ô về phía Xe, khi cả hai chưa từng di chuyển, giữa chúng không có quân, Vua không đang bị chiếu và không đi qua hay tới ô bị tấn công.',
      'Hòa khi bên đến lượt hết nước đi mà không bị chiếu, khi không bên nào đủ quân để chiếu hết, khi thế cờ lặp lại nhiều lần, hoặc sau nhiều nước không ăn quân và không đi Tốt.',
    ],
  },
  {
    id: 'animal-chess',
    slug: 'co-thu',
    name: 'Cờ Thú',
    tagline: 'Đưa quân vào hang đối thủ',
    available: true,
    title: 'Cờ Thú — cờ thú rừng, chơi với máy hoặc hai người trên trình duyệt',
    description:
      'Chơi cờ thú (cờ thú rừng) ngay trên trình duyệt: Voi, Sư tử, Hổ, Báo, Chó, Sói, Mèo, Chuột tranh nhau vào hang. Đấu với máy hoặc hai người cùng một máy.',
    intro: [
      'Cờ thú, còn gọi là cờ thú rừng, là trò chơi hai người với tám con vật có sức mạnh khác nhau. Con mạnh ăn con yếu, riêng Chuột lại ăn được Voi; ai đưa được một quân vào hang đối phương trước thì thắng.',
      'Trên VNPlay bạn chơi trên bàn 7×9 có sông, bẫy và hang, đấu với máy ở ba mức độ khó hoặc chơi hai người trên cùng một máy.',
    ],
    howTo: [
      'Mỗi bên có 8 quân. Đỏ đi trước; mỗi lượt đi một quân sang ô kề theo hàng ngang hoặc dọc.',
      'Thắng khi đưa một quân bất kỳ vào hang đối phương, khi đối phương hết quân hoặc không còn nước đi. Không được vào hang của chính mình.',
      'Một quân ăn được quân đối phương có số bằng hoặc nhỏ hơn nó: Voi 8, Sư tử 7, Hổ 6, Báo 5, Chó 4, Sói 3, Mèo 2, Chuột 1. Ngoại lệ: Chuột ăn được Voi, còn Voi không ăn được Chuột.',
      'Quân đứng trên bẫy của đối phương bị quân nào của đối phương cũng ăn được.',
      'Chỉ Chuột xuống được sông. Chuột dưới nước không ăn được quân trên bờ và ngược lại.',
      'Sư tử và Hổ nhảy thẳng qua sông theo hàng ngang hoặc dọc, trừ khi có Chuột nằm trên đường nhảy.',
      'Hòa khi cùng một thế cờ lặp lại 3 lần, hoặc sau 50 nước mỗi bên không ăn quân.',
    ],
  },
  {
    id: 'eight-ball',
    slug: 'bi-a-8-bi',
    name: 'Bi-a 8 Bi',
    tagline: 'Dọn hết bi của mình rồi hạ bi số 8',
    available: true,
    title: 'Bi-a 8 Bi — đánh bi-a lỗ với máy hoặc hai người trên trình duyệt',
    description:
      'Chơi bi-a 8 bi ngay trên trình duyệt: kéo cơ lấy lực, chỉnh cu-lê, trô, phê và đè bi (mát-xê). Đấu với máy ba mức độ khó hoặc hai người cùng một máy.',
    intro: [
      'Bi-a 8 bi là thể loại bi-a lỗ phổ biến nhất: mỗi người nhận một nhóm bảy bi, bi trơn hoặc bi khoang, đưa hết nhóm của mình vào lỗ rồi hạ bi số 8 để thắng.',
      'Bản trên VNPlay mô phỏng vật lý bàn bi-a có xoáy: kéo cơ về sau để lấy lực rồi thả để đánh, chọn điểm chạm đầu cơ để đánh cu-lê, trô, phê, và dựng cán cơ để đè bi (mát-xê) cho bi cái đi cong. Bạn đấu với máy ở ba mức độ khó hoặc chơi hai người trên cùng một máy.',
    ],
    howTo: [
      'Mục tiêu: đưa hết 7 bi nhóm mình (bi trơn 1–7 hoặc bi khoang 9–15) vào lỗ, rồi đưa bi số 8 vào lỗ.',
      'Kéo trên bàn để ngắm. Giữ cây cơ và kéo về sau để lấy lực, thả tay là đánh.',
      'Sau cú phá bàn còn mở; bi đầu tiên rơi hợp lệ thuộc nhóm nào thì người đánh nhận nhóm đó.',
      'Đưa được bi nhóm mình vào lỗ mà không phạm lỗi thì được đánh tiếp.',
      'Phạm lỗi khi bi cái rơi lỗ, không chạm bi nào, chạm sai bi trước, hoặc sau khi chạm không có bi nào rơi lỗ hay chạm băng. Khi đó đối thủ được đặt bi cái ở bất kỳ đâu trên bàn.',
      'Làm rơi bi số 8 khi còn bi nhóm mình, hoặc trong một cú phạm lỗi, là thua.',
      'Luật giản lược so với thi đấu: không phải gọi lỗ và không xét cú phá hợp lệ.',
    ],
  },
];

export function findGame(slug: string): GameInfo | undefined {
  return GAMES.find((game) => game.slug === slug);
}

/** Ảnh bìa của game, cũng là ảnh hiện khi chia sẻ liên kết. */
export function coverOf(game: GameInfo): string {
  return `common/cover-${game.id}.webp`;
}

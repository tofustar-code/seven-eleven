// 업무 도구 목록. 도구는 tools 폴더의 HTML 파일이고, 저마다 따로 돌아갑니다.
import { leave, session } from './common.js?v=20261230b';

if (!session.token) leave();
